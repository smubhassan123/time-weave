// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { markRead } from '@/client/reader/reader-cookie';

import { ReadingChrome } from './reading-chrome';
import type { ChromeRow, ReadingChromeProps } from './reading-chrome';
import { polyfillDialog } from './testing/dialog';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/r/1/lives/a',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const eventId = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const MECCA = 'c1';
const MEDINA = 'c2';

const row = (n: number, chapterId: string | null): ChromeRow => ({
  id: eventId(n),
  chapterId,
  periodId: null,
  title: `Event ${String(n)}`,
  years: null,
  href: `/r/2/lives/${LIFE}/read/${eventId(n)}`,
});

const props: ReadingChromeProps = {
  name: 'The Prophet',
  arabic: undefined,
  honorific: undefined,
  contentsLabel: 'Contents of this life',
  kind: 'chapter',
  headings: [
    { id: MECCA, title: 'The Meccan period', years: null, caption: null },
    { id: MEDINA, title: 'The Medinan period', years: null, caption: null },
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
/** Whether the screen is narrower than the rail's 900px, as the contents are a sheet there. */
let narrow = false;

beforeAll(polyfillDialog);

beforeEach(() => {
  narrow = false;
  window.matchMedia = ((query: string) => ({
    matches: narrow && query.includes('max-width'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
});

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

  it('groups a life with no chapters by period, with "Not placed in a period" after them', () => {
    const inPeriod = (n: number, periodId: string | null): ChromeRow => ({
      ...row(n, null),
      periodId,
    });
    const page = render({
      ...props,
      kind: 'period',
      items: [inPeriod(1, null), inPeriod(2, MECCA), inPeriod(3, MEDINA), inPeriod(4, MECCA)],
      unplaced: [],
    });
    expect(headings(page)).toEqual([
      'The Meccan period',
      'The Medinan period',
      'Not placed in a period',
    ]);
  });

  it('writes the periods of a chapter under its title, and nothing for a chapter with none', () => {
    const page = render({
      ...props,
      headings: [
        {
          id: MECCA,
          title: 'The road',
          years: null,
          caption: 'The Meccan period → The Medinan period',
        },
        { id: MEDINA, title: 'At home', years: null, caption: null },
      ],
    });
    expect([...page.querySelectorAll('h3 + p')].map((caption) => caption.textContent)).toEqual([
      'The Meccan period → The Medinan period',
    ]);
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

describe('the contents panel on a narrow screen', () => {
  const openButton = (page: HTMLElement) =>
    [...page.querySelectorAll('button')].find((button) =>
      button.textContent.startsWith('Contents'),
    );

  it('is a sheet that opens with the row being read in view, and closes with Done', () => {
    narrow = true;
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    const page = render(props);
    const sheet = page.querySelector<HTMLDialogElement>('dialog#reading-contents');
    expect(page.querySelector('nav#reading-contents')).toBeNull();
    expect(sheet?.hasAttribute('open')).toBe(false);
    expect(scrolled).toEqual([]);
    act(() => {
      openButton(page)?.click();
    });
    expect(sheet?.hasAttribute('open')).toBe(true);
    expect(sheet?.querySelector('[data-sheet-grip]')).not.toBeNull();
    expect(scrolled).toHaveLength(1);
    expect(scrolled[0]?.getAttribute('aria-current')).toBe('step');
    expect(scrolled[0]?.getAttribute('href')).toBe(`/r/2/lives/${LIFE}/read/${eventId(3)}`);
    const done = [...(sheet?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent === 'Done',
    );
    act(() => {
      done?.click();
    });
    expect(sheet?.hasAttribute('open')).toBe(false);
    expect(openButton(page)?.getAttribute('aria-expanded')).toBe('false');
  });

  it('is the rail, in the page and not a sheet, on a wide screen', () => {
    const page = render(props);
    expect(page.querySelector('nav#reading-contents')).not.toBeNull();
    expect(page.querySelector('dialog#reading-contents')).toBeNull();
  });
});

describe('the ⋯ menu of the phone’s bar', () => {
  it('is a sheet with the settings and share buttons as its actions', () => {
    const page = render(props);
    const menu = [...page.querySelectorAll('button')].find(
      (button) => button.getAttribute('aria-label') === 'Reading menu',
    );
    const sheet = menu?.nextElementSibling as HTMLDialogElement;
    expect(sheet.tagName).toBe('DIALOG');
    expect(sheet.hasAttribute('open')).toBe(false);
    act(() => {
      menu?.click();
    });
    expect(sheet.hasAttribute('open')).toBe(true);
    expect(sheet.querySelector('h2')?.textContent).toBe('Reading menu');
    const actions = [...sheet.querySelectorAll(':scope > div > div > button')].map(
      (button) => button.textContent,
    );
    expect(actions).toEqual(['Reading settings', 'Share']);
  });

  it('is there for a reading path too, which has no life to compare', () => {
    const page = render(props);
    expect(page.querySelector('[aria-label="Reading menu"]')).not.toBeNull();
    expect(page.textContent).not.toContain('Compare');
  });
});

describe('the contents of a long chapter', () => {
  const long: ReadingChromeProps = {
    ...props,
    headings: [{ id: MECCA, title: 'The Meccan period', years: null, caption: null }],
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
