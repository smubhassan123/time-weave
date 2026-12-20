// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import type { InThisLifeProps } from './in-this-life';
import { ReaderV2Bar } from './reader-v2-bar';
import { polyfillDialog } from './testing/dialog';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => '/r/1/v2/lives/a/read',
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(polyfillDialog);

const eventId = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const row = (n: number) => ({
  id: eventId(n),
  chapterId: null,
  periodId: null,
  title: `Event ${String(n)}`,
  years: null,
  href: `/v2/read/${eventId(n)}`,
});

const life: InThisLifeProps = {
  lifeName: 'The Prophet',
  weaveHref: '/weave',
  order: 'time',
  kind: 'chapter',
  headings: [],
  items: [row(1), row(2), row(3)],
  unplaced: [],
  currentId: eventId(2),
  position: 2,
  total: 3,
  previousHref: '/v2/read/1',
  nextHref: '/v2/read/3',
};
const turns = {
  previous: { title: 'Event 1', href: '/v2/read/1' },
  next: { title: 'Event 3', href: '/v2/read/3' },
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
  document.documentElement.removeAttribute('style');
});

function render(props: Parameters<typeof ReaderV2Bar>[0] = { life, turns }): HTMLElement {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => {
    root?.render(<ReaderV2Bar {...props} />);
  });
  return container;
}

const bar = (page: HTMLElement) => page.querySelector('nav');
const place = (page: HTMLElement) => page.querySelector<HTMLButtonElement>('nav button');

describe('the reading bar', () => {
  it('links the earlier and later events, named by their titles, round the place in the life', () => {
    const page = render();
    const links = [...(bar(page)?.querySelectorAll('a') ?? [])];
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Earlier: Event 1',
      'Later: Event 3',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/v2/read/1', '/v2/read/3']);
    expect(place(page)?.textContent).toBe('In this life · 2 of 3');
    expect(bar(page)?.getAttribute('aria-label')).toBe('Reading controls');
  });

  it('dims the earlier button at the first event and the later one at the last, and keeps both', () => {
    const first = render({ life, turns: { ...turns, previous: null } });
    expect(bar(first)?.querySelectorAll('a')).toHaveLength(1);
    const ends = [...(bar(first)?.querySelectorAll('[aria-disabled="true"]') ?? [])];
    expect(ends.map((end) => end.textContent)).toEqual(['‹No earlier event']);
    act(() => {
      root?.render(<ReaderV2Bar life={life} turns={{ ...turns, next: null }} />);
    });
    const last = [...(bar(first)?.querySelectorAll('[aria-disabled="true"]') ?? [])];
    expect(last.map((end) => end.textContent)).toEqual(['›No later event']);
    expect(bar(first)?.querySelectorAll('a')).toHaveLength(1);
  });

  it('opens the In this life card as a sheet from the place button, and closes it with Done', () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    const page = render();
    const sheet = page.querySelector('dialog');
    expect(sheet?.hasAttribute('open')).toBe(false);
    expect(sheet?.querySelector('h2')?.textContent).toBe('In this life');
    expect(sheet?.textContent).not.toContain('Event 3');
    act(() => {
      place(page)?.click();
    });
    expect(sheet?.hasAttribute('open')).toBe(true);
    expect(place(page)?.getAttribute('aria-expanded')).toBe('true');
    // The sheet's title names the card, so the card has no heading of its own.
    expect(sheet?.querySelectorAll('h2')).toHaveLength(1);
    expect(sheet?.querySelector('[aria-current="step"]')?.textContent).toBe('Event 2');
    expect(sheet?.textContent).toContain('2 of 3');
    expect(scrolled).toHaveLength(1);
    const done = [...(sheet?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent === 'Done',
    );
    act(() => {
      done?.click();
    });
    expect(sheet?.hasAttribute('open')).toBe(false);
    expect(place(page)?.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the sheet when the page turns, since it belongs to the event it was opened on', () => {
    Element.prototype.scrollIntoView = vi.fn();
    const page = render();
    act(() => {
      place(page)?.click();
    });
    const sheet = page.querySelector('dialog');
    expect(sheet?.hasAttribute('open')).toBe(true);
    act(() => {
      root?.render(
        <ReaderV2Bar
          life={{ ...life, currentId: eventId(3), position: 3 }}
          turns={{ previous: turns.next, next: null }}
        />,
      );
    });
    expect(sheet?.hasAttribute('open')).toBe(false);
    expect(place(page)?.textContent).toBe('In this life · 3 of 3');
  });
});

describe('the reading bar while the page scrolls', () => {
  /** A page `height` pixels tall on a screen 700px tall, scrolled to `top`. */
  function scrollTo(top: number, height = 4000) {
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: height,
    });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 700 });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: top });
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
  }
  const hidden = (page: HTMLElement) => bar(page)?.getAttribute('data-hidden');

  it('slides away on a scroll down, and comes back on a scroll up and at the end of the event', () => {
    const page = render();
    expect(hidden(page)).toBe('false');
    scrollTo(0);
    scrollTo(300);
    expect(hidden(page)).toBe('true');
    scrollTo(900);
    expect(hidden(page)).toBe('true');
    scrollTo(880);
    expect(hidden(page)).toBe('false');
    scrollTo(1500);
    expect(hidden(page)).toBe('true');
    scrollTo(3300);
    expect(hidden(page)).toBe('false');
  });

  it('stays on screen on a page too short to scroll', () => {
    const page = render();
    scrollTo(0, 650);
    scrollTo(40, 650);
    expect(hidden(page)).toBe('false');
  });
});
