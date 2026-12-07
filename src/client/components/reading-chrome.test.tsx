// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { markRead } from '@/client/reader/reader-cookie';

import { ReadingChrome } from './reading-chrome';
import type { ChromeRow, ReadingChromeProps } from './reading-chrome';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const eventId = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const MECCA = 'c1';
const MEDINA = 'c2';

const row = (n: number, chapterId: string | null): ChromeRow => ({
  id: eventId(n),
  chapterId,
  title: `Event ${String(n)}`,
  years: null,
  href: `/r/2/lives/${LIFE}/read/${eventId(n)}`,
});

const props: ReadingChromeProps = {
  name: 'The Prophet',
  arabic: undefined,
  honorific: undefined,
  contentsLabel: 'Contents of this life',
  chapters: [
    { id: MECCA, title: 'The Meccan period', years: null },
    { id: MEDINA, title: 'The Medinan period', years: null },
  ],
  // Chapters alternate with events that are in none, as time order lists them.
  items: [row(1, null), row(2, MECCA), row(3, null), row(4, MEDINA), row(5, MECCA)],
  unplaced: [row(6, null)],
  currentId: eventId(3),
  position: 3,
  previousHref: null,
  nextHref: null,
};

let container: HTMLElement | null = null;
let root: Root | null = null;

afterEach(() => {
  document.cookie = 'tw_reader=; Max-Age=0';
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  vi.restoreAllMocks();
});

function render(chrome: ReadingChromeProps): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<ReadingChrome {...chrome} />);
  });
  return container;
}

const headings = (page: HTMLElement) =>
  [...page.querySelectorAll('h3')].map((heading) => heading.textContent);
const titlesUnder = (heading: Element | undefined) =>
  [...(heading?.parentElement?.querySelectorAll('li a') ?? [])].map((link) =>
    link.textContent.replace(/Reading now|Not read yet/g, ''),
  );

describe('the contents of a life read in time order', () => {
  it('shows each chapter once with its events, and "Not placed in a chapter" once, where reading starts', () => {
    const page = render(props);
    expect(headings(page)).toEqual([
      'Not placed in a chapter',
      'The Meccan period',
      'The Medinan period',
      'Undated · order only',
    ]);
    const [other, meccan] = [...page.querySelectorAll('h3')];
    expect(titlesUnder(meccan)).toEqual(['Event 2', 'Event 5']);
    expect(titlesUnder(other)).toEqual(['Event 1', 'Event 3']);
  });

  it('keeps the author’s sequence in a telling, a heading wherever the chapter changes', () => {
    const page = render({
      ...props,
      order: { current: 'telling', hrefs: { time: '/time', telling: '/telling' } },
    });
    expect(headings(page)).toEqual([
      'Not placed in a chapter',
      'The Meccan period',
      'Not placed in a chapter',
      'The Medinan period',
      'The Meccan period',
      'Undated · order only',
    ]);
  });
});

describe('the contents panel on a phone', () => {
  it('opens with the row being read in view, and closes with a button that reads "Close"', () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    const page = render(props);
    expect(scrolled).toEqual([]);
    const open = [...page.querySelectorAll('button')].find((button) =>
      button.textContent.startsWith('Contents'),
    );
    act(() => {
      open?.click();
    });
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]?.getAttribute('aria-current')).toBe('step');
    expect(scrolled[0]?.getAttribute('href')).toBe(`/r/2/lives/${LIFE}/read/${eventId(3)}`);
    const close = page.querySelector('nav button');
    expect(close?.textContent).toBe('Close');
    act(() => {
      (close as HTMLElement).click();
    });
    expect(open?.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('the contents of a long chapter', () => {
  const long: ReadingChromeProps = {
    ...props,
    chapters: [{ id: MECCA, title: 'The Meccan period', years: null }],
    items: Array.from({ length: 14 }, (_, n) => row(n + 1, MECCA)),
    unplaced: [],
    currentId: eventId(14),
    position: 14,
  };
  const foldButtons = (page: HTMLElement) =>
    [...page.querySelectorAll('button')].filter((button) =>
      /^\+ \d+ more/.test(button.textContent),
    );
  const rowsOf = (page: HTMLElement) => [...page.querySelectorAll('li a')].length;

  it('folds the rest of it into "+ N more" and keeps the event being read', () => {
    const page = render({ ...long, currentId: eventId(1), position: 1 });
    expect(foldButtons(page).map((button) => button.textContent)).toEqual(['+ 9 more']);
    expect(rowsOf(page)).toBe(5);
    act(() => {
      foldButtons(page)[0]?.click();
    });
    expect(foldButtons(page)).toHaveLength(0);
    expect(rowsOf(page)).toBe(14);
  });

  it('folds read events past the first three into "+ N more read"', () => {
    for (let n = 1; n <= 8; n += 1) {
      markRead(
        eventId(n),
        document.cookie,
        (cookie) => {
          document.cookie = cookie;
        },
        false,
      );
    }
    const page = render(long);
    expect(foldButtons(page).map((button) => button.textContent)).toEqual([
      '+ 5 more read',
      '+ 3 more',
    ]);
    // The one being read is still a row, with the read ones before it three, not eight.
    expect(page.querySelector('[aria-current="step"]')?.textContent).toContain('Event 14');
  });
});
