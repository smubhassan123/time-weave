// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { EveryoneEvent } from '@/shared/model';

import { polyfillDialog } from '../testing/dialog';
import { eventResponse } from '../weave/testing/builders';

import { EveryoneView } from './everyone-view';
import type { EveryoneViewProps } from './everyone-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  usePathname: () => '/weaves/v2',
  useRouter: () => ({ push: vi.fn() }),
}));
const route = vi.hoisted(() => ({ event: vi.fn() }));
vi.mock('@/client/api/public-api', () => ({ publicApi: route }));

beforeAll(polyfillDialog);

let phone = false;
const watchers: { callback: IntersectionObserverCallback; target: Element }[] = [];
const scrolled = vi.fn();
beforeEach(() => {
  phone = false;
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('719'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = scrolled;
  Element.prototype.setPointerCapture = vi.fn();
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => 300,
  });
  watchers.length = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        watchers.push({ callback: this.callback, target });
      }
      disconnect() {
        // Nothing to release in the test.
      }
    },
  );
  window.history.replaceState(null, '', '/weaves/v2');
  route.event.mockImplementation((_release: number, eventId: string) =>
    Promise.resolve({
      ok: true,
      data: eventResponse(1, { title: `Story of ${eventId}`, people: [] }),
    }),
  );
});
afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth');
});

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const event = (
  id: string,
  years: string,
  names: readonly string[] = [],
  more = 0,
): EveryoneEvent => ({
  id,
  title: `Event ${id}`,
  years: { ce: years, ah: null },
  names: names.map((name) => ({ name, honorificKey: name === 'Abū Bakr' ? 'companion' : null })),
  more,
});
const many = (prefix: string, count: number): EveryoneEvent[] =>
  Array.from({ length: count }, (_, n) =>
    event(`${prefix}${String(n)}`, `${String(600 + (n % 20))} CE`),
  );

const meccan = {
  id: 'meccan',
  name: 'Meccan period',
  years: { ce: '610–622 CE', ah: null },
  previous: { id: 'before', name: 'Before prophethood' },
  next: { id: 'medinan', name: 'Medinan period' },
  everyone: 4,
};

async function view(extra: Partial<EveryoneViewProps> = {}): Promise<HTMLElement> {
  await act(async () => {
    root.render(
      <EveryoneView
        release={5}
        pinned={null}
        state={{ period: 'meccan', everyone: true }}
        period={meccan}
        range={null}
        certain={[event('a', '610 CE', ['Muhammad']), event('b', '615 CE')]}
        maybe={[event('c', '609–611 CE')]}
        share={<button type="button">Share</button>}
        {...extra}
      />,
    );
    await Promise.resolve();
  });
  return container;
}

function found<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error('Not in the page.');
  }
  return value;
}
const rowButtons = (page: ParentNode) => [...page.querySelectorAll<HTMLElement>('ol button')];
const click = async (element: HTMLElement) => {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
};
const press = (target: HTMLElement, key: string) => {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });
};
const hrefOf = (page: ParentNode, label: string) =>
  [...page.querySelectorAll('a')].find((link) => link.textContent === label)?.getAttribute('href');

describe('the list of everyone’s events', () => {
  it('lists the certain events in order, then the might-fall ones under their rule with window words', async () => {
    const page = await view();
    expect(found(page.querySelector('header h2')).textContent).toBe('Meccan period');
    expect(found(page.querySelector('header p')).textContent).toBe(
      '610–622 CE · 2 events · 1 might fall here',
    );
    expect(page.querySelector('header a')).toBeNull();
    expect(rowButtons(page).map((row) => row.textContent)).toEqual([
      'Event aMuhammad610 CE',
      'Event b615 CE',
      'Event cbetween 609–611 CE',
    ]);
    const rule = found(page.querySelector('h3'));
    expect(rule.textContent).toBe('Might fall in this period (1)');
    const lists = [...page.querySelectorAll('ol')];
    expect(lists).toHaveLength(2);
    expect(found(lists[0]).compareDocumentPosition(rule)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(rule.compareDocumentPosition(found(lists[1]))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(found(lists[1]).getAttribute('aria-label')).toBe(
      'Everyone’s events that might fall in this period',
    );
  });

  it('names at most three people with their honorific, and how many more', async () => {
    const page = await view({
      certain: [
        event('a', '610 CE', ['Abū Bakr', 'Khadījah', 'Muhammad'], 4),
        event('b', '611 CE', ['Zayd'], 0),
      ],
      maybe: [],
    });
    expect(rowButtons(page).map((row) => row.textContent)).toEqual([
      'Event aAbū Bakr رضي الله عنهmay God be pleased with him(ra), Khadījah, Muhammad and 4 more610 CE',
      'Event bZayd611 CE',
    ]);
  });

  it('titles the header of years with both calendars, and says "these years" for the rule', async () => {
    const page = await view({
      state: { since: '1 AH', everyone: true },
      period: null,
      range: {
        title: { ce: 'From 622 CE', ah: 'From 1 AH' },
        extent: { lower: '0', lowerInclusive: true, upper: null, upperInclusive: false },
        everyone: 3,
      },
    });
    expect(found(page.querySelector('header h2')).textContent).toBe('From 1 AHFrom 622 CE');
    expect(found(page.querySelector('h3')).textContent).toBe('Might fall in these years (1)');
    expect(page.querySelector('nav')).toBeNull();
  });

  it('says so when the window has no events', async () => {
    const page = await view({ certain: [], maybe: [] });
    expect(page.textContent).toContain('No events are dated in these years yet.');
    expect(page.querySelector('ol')).toBeNull();
    expect(page.textContent).not.toContain('Show more');
  });

  it('shows 100 rows, and Show more reveals the next 100, the might-fall rows after the certain ones', async () => {
    const page = await view({ certain: many('c', 230), maybe: many('m', 20) });
    expect(rowButtons(page)).toHaveLength(100);
    expect(page.querySelector('h3')).toBeNull();
    await click(
      found([...page.querySelectorAll('button')].find((b) => b.textContent === 'Show more')),
    );
    expect(rowButtons(page)).toHaveLength(200);
    await click(
      found([...page.querySelectorAll('button')].find((b) => b.textContent === 'Show more')),
    );
    expect(rowButtons(page)).toHaveLength(250);
    expect(found(page.querySelector('h3')).textContent).toBe('Might fall in this period (20)');
    expect(page.textContent).not.toContain('Show more');
  });

  it('reveals more as the button scrolls into view, as the page of all lives does', async () => {
    const page = await view({ certain: many('c', 150), maybe: [] });
    act(() => {
      watchers
        .at(-1)
        ?.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
    });
    expect(rowButtons(page)).toHaveLength(150);
  });

  it('moves between rows with the up and down arrow keys, and stops at the ends', async () => {
    const page = await view();
    const [first, second, third] = rowButtons(page);
    found(first).focus();
    press(found(first), 'ArrowDown');
    expect(document.activeElement).toBe(second);
    press(found(second), 'ArrowDown');
    expect(document.activeElement).toBe(third);
    press(found(third), 'ArrowDown');
    expect(document.activeElement).toBe(third);
    press(found(third), 'ArrowUp');
    expect(document.activeElement).toBe(second);
    press(found(first), 'ArrowUp');
    expect(document.activeElement).toBe(second);
  });
});

describe('the toolbar of everyone’s events', () => {
  it('has "Everyone" in place of the lives, no Weave | List switch, and Back to the weave of the same window and lives', async () => {
    const page = await view({
      state: { entities: ['x', 'y'], period: 'meccan', everyone: true, dates: 'ce', view: 'list' },
    });
    const toolbar = found(page.querySelector('[role="group"]'));
    expect(toolbar.textContent).toContain('Everyone');
    expect(page.querySelector('ul[aria-label="Lives in this view"]')).toBeNull();
    expect(toolbar.textContent).not.toContain('Add a life');
    expect(toolbar.querySelectorAll('a[href*="view=list"]')).toHaveLength(0);
    expect(toolbar.textContent).toContain('Years');
    expect(hrefOf(page, 'Back to the weave')).toBe(
      '/weaves/v2?entities=x,y&period=meccan&dates=ce',
    );
    expect(hrefOf(page, 'Back to the current weave')).toBeUndefined();
  });

  it('goes back to the window alone when the address named no lives, and keeps the release it pins', async () => {
    const page = await view({
      pinned: 3,
      state: { since: '1 AH', until: '10 AH', everyone: true },
      period: null,
      range: {
        title: { ce: '1 AH – 10 AH', ah: null },
        extent: { lower: '0', lowerInclusive: true, upper: '9', upperInclusive: false },
        everyone: 3,
      },
    });
    expect(hrefOf(page, 'Back to the weave')).toBe(
      '/weaves/v2?since=1%20AH&until=10%20AH&release=3',
    );
  });

  it('keeps everyone=1 in the links to the periods either side, with the lives as named', async () => {
    const page = await view({
      state: { entities: ['x'], period: 'meccan', everyone: true, dates: 'ce' },
    });
    expect(hrefOf(page, '‹ Before prophethood')).toBe(
      '/weaves/v2?entities=x&period=before&everyone=1&dates=ce',
    );
    expect(hrefOf(page, 'Medinan period ›')).toBe(
      '/weaves/v2?entities=x&period=medinan&everyone=1&dates=ce',
    );
  });

  it('leaves out the link at an end of the periods', async () => {
    const page = await view({ period: { ...meccan, previous: null } });
    expect(hrefOf(page, '‹ Before prophethood')).toBeUndefined();
    expect(hrefOf(page, 'Medinan period ›')).toBe('/weaves/v2?period=medinan&everyone=1');
  });
});

describe('opening an event of the list', () => {
  it('opens it in the pane, read as everyone, and writes it into the address', async () => {
    const page = await view();
    await click(found(rowButtons(page)[1]));
    const pane = found(page.querySelector('aside'));
    expect(found(pane.querySelector('h2')).textContent).toBe('Event b');
    expect(pane.textContent).toContain('615 CE');
    expect(route.event).toHaveBeenCalledWith(5, 'b', undefined);
    expect(rowButtons(page)[1]?.getAttribute('aria-current')).toBe('true');
    expect(new URLSearchParams(window.location.search).get('open')).toBe('b');
    expect(new URLSearchParams(window.location.search).get('everyone')).toBe('1');
    // "Read this event" is the event's own page, with no life to read it as.
    expect(pane.querySelector('a[href^="/r/5/events/b"]')).not.toBeNull();
  });

  it('opens with the event of the address, and steps into the might-fall rows and back', async () => {
    const page = await view({ state: { period: 'meccan', everyone: true, open: 'b' } });
    const pane = found(page.querySelector('aside'));
    const later = found(pane.querySelector<HTMLButtonElement>('button[aria-label="Later event"]'));
    const earlier = found(
      pane.querySelector<HTMLButtonElement>('button[aria-label="Earlier event"]'),
    );
    await click(later);
    expect(found(pane.querySelector('h2')).textContent).toBe('Event c');
    expect(later.disabled).toBe(true);
    await click(earlier);
    expect(found(pane.querySelector('h2')).textContent).toBe('Event b');
  });

  it('reveals a row that stepping reaches beyond the rows shown', async () => {
    const page = await view({
      certain: many('c', 101),
      maybe: [],
      state: { period: 'meccan', everyone: true, open: 'c99' },
    });
    expect(rowButtons(page)).toHaveLength(100);
    await click(found(page.querySelector<HTMLElement>('button[aria-label="Later event"]')));
    expect(rowButtons(page)).toHaveLength(101);
    expect(found(page.querySelector('aside h2')).textContent).toBe('Event c100');
  });

  it('closes the pane, keeps the rest of the address, and leaves the list as it was', async () => {
    const page = await view({ state: { period: 'meccan', everyone: true, open: 'a' } });
    await click(found(page.querySelector<HTMLElement>('button[aria-label="Close the event"]')));
    expect(page.querySelector('aside')).toBeNull();
    expect(window.location.search).toBe('?period=meccan&everyone=1');
    expect(rowButtons(page)).toHaveLength(3);
  });

  it('opens the event in the tray on a phone', async () => {
    phone = true;
    const page = await view();
    await click(found(rowButtons(page)[0]));
    expect(page.querySelector('aside')).toBeNull();
    expect(found(document.querySelector('dialog[open]')).textContent).toContain('Event a');
  });
});
