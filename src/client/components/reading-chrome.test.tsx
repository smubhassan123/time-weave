// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReadingChrome } from './reading-chrome';
import type { ChromeRow, ReadingChromeProps } from './reading-chrome';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const eventId = (n: number) => `0000000${String(n)}-0000-4000-8000-000000000000`;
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
