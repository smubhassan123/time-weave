// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { hrefs } from '@/shared/model';
import type { ComparisonResponse, EventResponse } from '@/shared/model';

import { polyfillDialog } from '../testing/dialog';
import { eventResponse, id, passage, weavePassages } from '../weave/testing/builders';

import { PANE_MIN, PANE_STEP } from './pane-width';
import { layoutStoryline } from './storyline';
import { releaseOne } from './testing/release-one';
import { WeaveV2View } from './weave-v2-view';
import type { WeaveV2ViewProps } from './weave-v2-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  usePathname: () => '/weaves/v2',
  useRouter: () => ({ push: vi.fn() }),
}));
const route = vi.hoisted(() => ({ event: vi.fn() }));
vi.mock('@/client/api/public-api', () => ({ publicApi: route }));

beforeAll(polyfillDialog);

/** What the browser says of the window: a phone is under 720px wide, the page 1280px, the pane 300px at first. */
let phone = false;
const capture = vi.fn();
beforeEach(() => {
  phone = false;
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('719'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 1280,
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.tagName === 'ASIDE' ? Number.parseInt(this.style.width, 10) || 300 : 0;
    },
  });
  Element.prototype.setPointerCapture = capture;
  window.history.replaceState(null, '', '/weaves/v2');
  route.event.mockImplementation((_release: number, eventId: string) =>
    Promise.resolve({ ok: true, data: RESPONSES.get(eventId) ?? NOBODY }),
  );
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
});

const [A, B, C] = [1, 2, 3].map(id) as [string, string, string];
const [BIRTH, BADR, UHUD, MEDINAN] = [101, 112, 113, 203].map(id) as [
  string,
  string,
  string,
  string,
];
const NAMES = ['Muhammad', 'Abū Bakr', 'ʿUmar'];
const world = releaseOne(3);
const lives = world.lanes.map((lane, at) => ({
  id: lane.entityId,
  name: NAMES[at] ?? '',
  arabic: undefined,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  isOngoing: false,
}));
const PASSAGES = weavePassages({
  passages: [
    passage(1, '8:1', { eventNs: [112] }),
    passage(2, 'Bukhari 3', { kind: 'hadith', eventNs: [112] }),
    passage(3, '3:121', { eventNs: [113] }),
  ],
  events: [],
});

/** Badr as its own route lists it: someone outside the weave first, and the three lives after. */
const RESPONSES = new Map<string, EventResponse>([
  [
    BADR,
    eventResponse(112, {
      title: 'Battle of Badr',
      summary: 'The first battle between Mecca and Medina.',
      total: 300,
      people: [
        { n: 50, name: 'Ḥamzah', role: 'Fought' },
        { n: 3, name: 'ʿUmar', role: 'Fought' },
        { n: 1, name: 'Muhammad', role: 'Commander', headline: 'Led the army' },
        { n: 2, name: 'Abū Bakr', role: 'At his side' },
      ],
    }),
  ],
  [
    UHUD,
    eventResponse(113, {
      title: 'Battle of Uḥud',
      bodyHtml: '<p>It began at dawn.</p>',
      people: [],
    }),
  ],
]);
const NOBODY = eventResponse(0, { title: 'Nobody', people: [] });

const rowsOf = (response: ComparisonResponse = world, period?: string) =>
  layoutStoryline(
    { comparison: response, lives },
    { phone: false, width: 1280, sharedOnly: false, ...(period === undefined ? {} : { period }) },
  );
const rows = rowsOf().rows;
const at = (eventId: string) => rows.findIndex((row) => row.eventId === eventId);

/** The view as the page opens it: each call is a fresh mount, with the state its address gives. */
async function view(extra: Partial<WeaveV2ViewProps> = {}): Promise<HTMLElement> {
  act(() => {
    root.unmount();
  });
  root = createRoot(container);
  await act(async () => {
    root.render(
      <WeaveV2View
        release={5}
        pinned={null}
        title="3 lives"
        state={{ entities: [A, B, C] }}
        lives={lives}
        allLives={[]}
        period={null}
        busiest={[]}
        comparison={world}
        undated={{ events: [], participations: [] }}
        passages={PASSAGES}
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
const pane = (page: ParentNode) => found(page.querySelector<HTMLElement>('aside'));
const bar = (page: ParentNode) => found(page.querySelector<HTMLElement>('[role="separator"]'));
const button = (page: ParentNode, label: string) =>
  found(page.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`));
const click = async (element: HTMLElement) => {
  await act(async () => {
    element.click();
    await Promise.resolve();
  });
};
const readLink = (area: ParentNode) =>
  found([...area.querySelectorAll('a')].find((a) => a.textContent.startsWith('Read this event')));
const openRow = (page: ParentNode) => page.querySelector('ol [aria-current="true"]');
const addressOpen = () => new URLSearchParams(window.location.search).get('open');
const scrollerOf = (page: ParentNode) =>
  found(page.querySelector('ol')?.parentElement?.parentElement);

describe('the event pane', () => {
  it('opens beside the canvas when a row is clicked, with the title, date, period, people, opening lines and passage count', async () => {
    const page = await view();
    expect(page.querySelector('aside')).toBeNull();
    await click(found(rowButtons(page)[at(BADR)]));
    const open = pane(page);
    const row = found(rows[at(BADR)]);
    expect(open.querySelector('h2')?.textContent).toBe('Battle of Badr');
    expect(open.textContent).toContain('Selected event');
    expect(open.querySelector('.date')?.textContent).toContain(found(row.years).ce);
    expect(open.textContent).toContain('Medinan period');
    expect(open.querySelector('p')?.textContent).toMatch(/Medinan period$/);
    // The lives of the weave first, in lane order, then the rest; each with an avatar, a name and a part.
    const people = [...open.querySelectorAll('ul[aria-label="People in this event"] li')];
    expect(people.map((person) => person.textContent)).toEqual([
      'MuhammadCommander · Led the army',
      'Abū BakrAt his side',
      'ʿUmarFought',
      'ḤamzahFought',
      '296 more in the full story',
    ]);
    expect(people[0]?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(open.textContent).toContain('The first battle between Mecca and Medina.');
    expect(open.textContent).toContain('2 passages tied to this event');
    expect(route.event).toHaveBeenCalledWith(5, BADR, undefined);
  });

  it('opens with the event of the address, and shows the start of its story when it has no summary', async () => {
    const page = await view({ state: { entities: [A, B, C], open: UHUD } });
    expect(pane(page).textContent).toContain('It began at dawn.');
    expect(pane(page).textContent).toContain('1 passage tied to this event');
    expect(openRow(page)?.textContent).toContain('Battle of Uḥud');
  });

  it('says nothing of passages for an event that has none, and waits for the story with a spinner', async () => {
    route.event.mockReturnValue(new Promise(() => undefined));
    const page = await view({ state: { entities: [A, B, C], open: BIRTH } });
    expect(pane(page).textContent).not.toContain('passage');
    expect(pane(page).querySelector('[role="status"]')?.textContent).toBe('Loading the story…');
    expect(pane(page).querySelector('h2')?.textContent).toBe('Birth of the Prophet');
  });

  it('says when the story could not be loaded, and tries again', async () => {
    route.event.mockResolvedValueOnce({ ok: false });
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    expect(pane(page).querySelector('[role="alert"]')?.textContent).toContain(
      'The story could not be loaded.',
    );
    await click(
      found([...pane(page).querySelectorAll('button')].find((b) => b.textContent === 'Try again')),
    );
    expect(pane(page).textContent).toContain('The first battle');
  });

  it('closes with its close button, and drops open= from the address', async () => {
    const page = await view();
    await click(found(rowButtons(page)[at(BADR)]));
    expect(addressOpen()).toBe(BADR);
    await click(button(page, 'Close the event'));
    expect(page.querySelector('aside')).toBeNull();
    expect(openRow(page)).toBeNull();
    expect(window.location.search).not.toContain('open=');
    // Focus is back on the row that was open.
    expect(document.activeElement).toBe(rowButtons(page)[at(BADR)]);
  });

  it('closes on Escape from inside it', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    act(() => {
      pane(page).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(page.querySelector('aside')).toBeNull();
    expect(addressOpen()).toBeNull();
  });

  it('reads this event in reader v2 as the first of the weave’s lives in it', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const read = readLink(pane(page));
    expect(read.getAttribute('href')).toBe(hrefs.lifeReading(5, A, BADR));
    expect(read.getAttribute('href')).toBe(`/r/5/v2/lives/${A}/read/${BADR}`);
  });

  it('opens “Read this event” in a new tab, with an icon, and says so to a screen reader', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const read = readLink(pane(page));
    expect(read.getAttribute('target')).toBe('_blank');
    expect(read.getAttribute('rel')).toContain('noopener');
    expect(read.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(read.textContent).toBe('Read this event (opens in a new tab)');
    expect(read.querySelector('.visually-hidden')?.textContent).toBe(' (opens in a new tab)');
  });

  it('reads it as the life of as= when that life is in the event, else as the first', async () => {
    const asB = await view({ state: { entities: [A, B, C], open: BADR, as: B } });
    expect(pane(asB).querySelector('a')?.getAttribute('href')).toBe(hrefs.lifeReading(5, B, BADR));
    // Abū Bakr is not in the Birth of the Prophet, so it is read as the one who is.
    const outside = await view({ state: { entities: [A, B, C], open: BIRTH, as: B } });
    expect(pane(outside).querySelector('a')?.getAttribute('href')).toBe(
      hrefs.lifeReading(5, A, BIRTH),
    );
    const everyone = await view({ state: { entities: [A, B, C], open: BADR, as: 'everyone' } });
    expect(pane(everyone).querySelector('a')?.getAttribute('href')).toBe(
      hrefs.lifeReading(5, A, BADR),
    );
  });

  it('keeps as= in the address while an event is open, and drops it when none is', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR, as: B } });
    await click(button(page, 'Later event'));
    expect(window.location.search).toContain(`as=${B}`);
    await click(button(page, 'Close the event'));
    expect(window.location.search).not.toContain('as=');
  });
});

describe('the pane before the event’s own route answers (M107)', () => {
  beforeEach(() => {
    route.event.mockReturnValue(new Promise(() => undefined));
  });

  it('shows the title, the dates, the people of the weave and the passage count at once, and no full-pane spinner', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const open = pane(page);
    const row = found(rows[at(BADR)]);
    expect(open.querySelector('h2')?.textContent).toBe('Battle of Badr');
    expect(open.textContent).toContain('Selected event');
    expect(open.querySelector('.date')?.textContent).toContain(found(row.years).ce);
    expect(open.textContent).toContain('Medinan period');
    // The lives of the weave in the event, in lane order, each with an avatar and the role the weave holds.
    const people = [...open.querySelectorAll('ul[aria-label="People in this event"] li')];
    expect(people.map((person) => person.textContent)).toEqual([
      'MuhammadParticipant',
      'Abū BakrParticipant',
      'ʿUmarParticipant',
    ]);
    expect(people[0]?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(open.textContent).toContain('2 passages tied to this event');
    // Only the story waits, with the small spinner on a line of its own.
    expect(open.querySelector('[class*="area"]')).toBeNull();
    expect(open.querySelector('[role="status"]')?.parentElement?.tagName).toBe('P');
  });

  it('keeps the head and the first rows where they are when the answer comes', async () => {
    let answer: (value: unknown) => void = () => undefined;
    route.event.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const head = pane(page).querySelector('h2')?.parentElement;
    const before = [...pane(page).querySelectorAll('ul[aria-label] li')].map(
      (li) => li.textContent,
    );
    await act(async () => {
      answer({ ok: true, data: RESPONSES.get(BADR) });
      await Promise.resolve();
    });
    expect(pane(page).querySelector('h2')?.parentElement).toBe(head);
    const after = [...pane(page).querySelectorAll('ul[aria-label] li')].map((li) => li.textContent);
    // The same lives are first, in the same order, now with the parts the route lists.
    expect(after.slice(0, before.length)).toEqual([
      'MuhammadCommander · Led the army',
      'Abū BakrAt his side',
      'ʿUmarFought',
    ]);
    expect(pane(page).querySelector('[role="status"]')).toBeNull();
  });
});

describe('reading the neighbours ahead (M107)', () => {
  const setSaveData = (value: boolean | undefined) => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: value === undefined ? undefined : { saveData: value },
    });
  };
  afterEach(() => {
    setSaveData(undefined);
  });
  const asked = () => route.event.mock.calls.map(([, eventId]) => eventId as string);

  it('asks for the earlier and the later event, once each and at low priority, after this one has loaded', async () => {
    await view({ state: { entities: [A, B, C], open: BADR } });
    const around = [rows[at(BADR) - 1], rows[at(BADR) + 1]].map((row) => found(row).eventId);
    expect(asked()).toEqual([BADR, ...around]);
    expect(route.event).toHaveBeenNthCalledWith(1, 5, BADR, undefined);
    expect(route.event).toHaveBeenNthCalledWith(2, 5, around[0], undefined, { priority: 'low' });
    expect(route.event).toHaveBeenNthCalledWith(3, 5, around[1], undefined, { priority: 'low' });
  });

  it('asks for none while this event is still loading', async () => {
    route.event.mockReturnValue(new Promise(() => undefined));
    await view({ state: { entities: [A, B, C], open: BADR } });
    expect(asked()).toEqual([BADR]);
  });

  it('asks for none when the browser says the reader is saving data', async () => {
    setSaveData(true);
    await view({ state: { entities: [A, B, C], open: BADR } });
    expect(asked()).toEqual([BADR]);
  });

  it('shows a neighbour that was read ahead without asking for it again, and reads ahead only the new neighbour', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const next = found(rows[at(BADR) + 1]);
    route.event.mockReturnValue(new Promise(() => undefined));
    await click(button(page, 'Later event'));
    expect(pane(page).querySelector('h2')?.textContent).toBe(next.title);
    expect(pane(page).querySelector('[role="status"]')).toBeNull();
    expect(asked().filter((eventId) => eventId === next.eventId)).toHaveLength(1);
    expect(new Set(asked()).size).toBe(asked().length);
    expect(asked()).toHaveLength(4);
  });
});

describe('the pane’s head', () => {
  it('has the rubric, then the earlier, later and close buttons in one container, with the title outside it', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const open = pane(page);
    const rubric = found(
      [...open.querySelectorAll('span')].find((s) => s.textContent === 'Selected event'),
    );
    const buttons = found(rubric.nextElementSibling as HTMLElement | null);
    expect(rubric.parentElement?.parentElement).toBe(open.querySelector('h2')?.parentElement);
    expect([...buttons.children].map((child) => child.getAttribute('aria-label'))).toEqual([
      'Earlier event',
      'Later event',
      'Close the event',
    ]);
    expect(buttons.contains(found(open.querySelector('h2')))).toBe(false);
    expect(open.getAttribute('aria-label')).toBe('Selected event');
  });
});

describe('the earlier and later buttons', () => {
  it('step to the row before and the row after, which stays selected and is where the address is', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    await click(button(page, 'Later event'));
    expect(pane(page).querySelector('h2')?.textContent).toBe('Battle of Uḥud');
    expect(addressOpen()).toBe(UHUD);
    expect(page.querySelectorAll('ol [aria-current="true"]')).toHaveLength(1);
    expect(rowButtons(page)[at(UHUD)]?.getAttribute('aria-current')).toBe('true');
    await click(button(page, 'Earlier event'));
    await click(button(page, 'Earlier event'));
    expect(pane(page).querySelector('h2')?.textContent).toBe(rows[at(BADR) - 1]?.title);
    expect(addressOpen()).toBe(rows[at(BADR) - 1]?.eventId);
  });

  it('scroll the canvas to the row they step to', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    await click(button(page, 'Later event'));
    expect(scrollerOf(page).scrollTop).toBe(rows[at(UHUD)]?.y);
    await click(button(page, 'Earlier event'));
    expect(scrollerOf(page).scrollTop).toBe(rows[at(BADR)]?.y);
  });

  it('are round icon buttons that are disabled at the first and the last row', async () => {
    const first = await view({ state: { entities: [A, B, C], open: found(rows[0]).eventId } });
    expect(button(first, 'Earlier event').disabled).toBe(true);
    expect(button(first, 'Later event').disabled).toBe(false);
    const last = await view({ state: { entities: [A, B, C], open: found(rows.at(-1)).eventId } });
    expect(button(last, 'Earlier event').disabled).toBe(false);
    expect(button(last, 'Later event').disabled).toBe(true);
    expect(last.querySelectorAll('aside button svg')).toHaveLength(3);
  });

  describe('in a period', () => {
    const inPeriod = rowsOf(world, MEDINAN);
    const period = {
      id: MEDINAN,
      name: 'Medinan period',
      years: null,
      previous: null,
      next: null,
      everyone: 3,
    };

    it('go on from the last woven row into the rows that might fall in it, and stop at the last of those', async () => {
      const lastWoven = found(inPeriod.rows.at(-1));
      const firstMaybe = found(inPeriod.maybe[0]);
      const lastMaybe = found(inPeriod.maybe.at(-1));
      expect(inPeriod.maybe.length).toBeGreaterThan(1);
      const page = await view({
        period,
        state: { entities: [A, B, C], period: MEDINAN, open: lastWoven.eventId },
      });
      await click(button(page, 'Later event'));
      expect(pane(page).querySelector('h2')?.textContent).toBe(firstMaybe.title);
      expect(addressOpen()).toBe(firstMaybe.eventId);
      expect(scrollerOf(page).scrollTop).toBe(firstMaybe.y);
      await click(button(page, 'Earlier event'));
      expect(pane(page).querySelector('h2')?.textContent).toBe(lastWoven.title);

      const end = await view({
        period,
        state: { entities: [A, B, C], period: MEDINAN, open: lastMaybe.eventId },
      });
      expect(button(end, 'Later event').disabled).toBe(true);
    });
  });
});

describe('the bar between the canvas and the pane', () => {
  const press = (target: HTMLElement, key: string) => {
    act(() => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    });
  };
  const pointer = (target: HTMLElement, type: string, x: number) => {
    act(() => {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, pointerId: 1 }));
    });
  };
  const widthOf = (page: ParentNode) => pane(page).style.width;

  it('is a focusable, vertical separator named "Resize the event pane", with the pane’s width and limits', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const separator = bar(page);
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
    expect(separator.getAttribute('aria-label')).toBe('Resize the event pane');
    expect(separator.tabIndex).toBe(0);
    expect(separator.getAttribute('aria-valuenow')).toBe('300');
    expect(separator.getAttribute('aria-valuemin')).toBe(String(PANE_MIN));
    expect(separator.getAttribute('aria-valuemax')).toBe('1068');
    // It sits between the canvas and the pane.
    expect(separator.previousElementSibling).toBe(scrollerOf(page));
    expect(separator.nextElementSibling).toBe(pane(page));
  });

  it('is not there with no event open', async () => {
    const page = await view();
    expect(page.querySelector('[role="separator"]')).toBeNull();
  });

  it('widens the pane as a pointer drags it left, and narrows it as it goes right', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const separator = bar(page);
    expect(widthOf(page)).toBe('');
    pointer(separator, 'pointerdown', 900);
    expect(capture).toHaveBeenCalledWith(1);
    pointer(separator, 'pointermove', 800);
    expect(widthOf(page)).toBe('400px');
    expect(separator.getAttribute('aria-valuenow')).toBe('400');
    pointer(separator, 'pointermove', 950);
    expect(widthOf(page)).toBe('250px');
    pointer(separator, 'pointerup', 950);
    // Once let go, a move of the pointer does nothing.
    pointer(separator, 'pointermove', 100);
    expect(widthOf(page)).toBe('250px');
  });

  it('holds the pane at 240px at least, and leaves the canvas its room', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const separator = bar(page);
    pointer(separator, 'pointerdown', 900);
    pointer(separator, 'pointermove', 1270);
    expect(widthOf(page)).toBe('240px');
    pointer(separator, 'pointermove', 0);
    expect(widthOf(page)).toBe('1068px');
    expect(separator.getAttribute('aria-valuenow')).toBe('1068');
  });

  it('moves 24px for a left or right arrow key, and takes no other key', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const separator = bar(page);
    press(separator, 'ArrowLeft');
    expect(widthOf(page)).toBe(`${String(300 + PANE_STEP)}px`);
    press(separator, 'ArrowLeft');
    expect(widthOf(page)).toBe('348px');
    press(separator, 'ArrowRight');
    expect(widthOf(page)).toBe('324px');
    press(separator, 'ArrowUp');
    expect(widthOf(page)).toBe('324px');
    for (let step = 0; step < 6; step += 1) {
      press(separator, 'ArrowRight');
    }
    expect(widthOf(page)).toBe('240px');
  });

  it('keeps the width while the reader steps from event to event', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    press(bar(page), 'ArrowLeft');
    await click(button(page, 'Later event'));
    expect(widthOf(page)).toBe('324px');
  });

  it('lets the canvas narrow to 520px and then scroll sideways, and only beside a pane', async () => {
    const closed = await view();
    expect(
      scrollerOf(closed).querySelector<HTMLElement>('div')?.style.getPropertyValue('--floor'),
    ).toBe('0px');
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    expect(
      scrollerOf(page).querySelector<HTMLElement>('div')?.style.getPropertyValue('--floor'),
    ).toBe('520px');
  });
});

describe('the tray on a phone', () => {
  beforeEach(() => {
    phone = true;
  });
  // The toolbar's own sheets are in the page too, shut.
  const tray = (page: ParentNode) => found(page.querySelector<HTMLDialogElement>('dialog[open]'));
  const isOpen = (page: ParentNode) => page.querySelector('dialog[open]') !== null;
  const touch = (target: Element, type: string, y: number, ms: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientY: y }] });
    Object.defineProperty(event, 'timeStamp', { value: ms });
    act(() => {
      target.dispatchEvent(event);
    });
  };

  it('opens instead of the pane, with the same content and the arrows', async () => {
    const page = await view();
    await click(found(rowButtons(page)[at(BADR)]));
    expect(page.querySelector('aside')).toBeNull();
    expect(page.querySelector('[role="separator"]')).toBeNull();
    const open = tray(page);
    expect(open.hasAttribute('open')).toBe(true);
    expect(open.getAttribute('aria-label')).toBe('Battle of Badr');
    expect(open.querySelector('h2')?.textContent).toBe('Battle of Badr');
    expect(open.textContent).toContain('Medinan period');
    expect(open.textContent).toContain('MuhammadCommander · Led the army');
    expect(open.textContent).toContain('The first battle between Mecca and Medina.');
    expect(open.textContent).toContain('2 passages tied to this event');
    expect(readLink(open).getAttribute('href')).toBe(hrefs.lifeReading(5, A, BADR));
    expect(readLink(open).getAttribute('target')).toBe('_blank');
    expect(readLink(open).getAttribute('rel')).toContain('noopener');
    expect(readLink(open).querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(addressOpen()).toBe(BADR);
  });

  it('has only Close at the top, and at the bottom the read link then the stacked earlier and later buttons', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const open = tray(page);
    const close = button(open, 'Close the event');
    expect(
      [...found(close.parentElement).children].map((child) => child.getAttribute('aria-label')),
    ).toEqual(['Close the event']);
    expect(open.textContent).toContain('Selected event');
    const steps = found(button(open, 'Earlier event').parentElement);
    expect([...steps.children].map((child) => child.getAttribute('aria-label'))).toEqual([
      'Earlier event',
      'Later event',
    ]);
    expect(steps.previousElementSibling).toBe(readLink(open));
    expect(steps.parentElement?.lastElementChild).toBe(steps);
  });

  it('steps to the earlier and later events, scrolling the canvas to them', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    await click(button(page, 'Later event'));
    expect(tray(page).querySelector('h2')?.textContent).toBe('Battle of Uḥud');
    const onPhone = layoutStoryline(
      { comparison: world, lives },
      { phone: true, width: 1280, sharedOnly: false, rowHeights: new Map() },
    ).rows;
    expect(scrollerOf(page).scrollTop).toBe(onPhone[at(UHUD)]?.y);
    expect(button(page, 'Earlier event').disabled).toBe(false);
  });

  it('stops the page behind from scrolling while it is open', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    expect(document.documentElement.style.overflow).toBe('hidden');
    act(() => {
      tray(page).close();
    });
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('closes from its handle, and drops open=', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    Object.defineProperty(tray(page), 'offsetHeight', { value: 400, configurable: true });
    const handle = found(tray(page).querySelector('[data-sheet-grip]'));
    touch(handle, 'touchstart', 100, 0);
    touch(handle, 'touchmove', 300, 300);
    touch(handle, 'touchend', 300, 310);
    expect(isOpen(page)).toBe(false);
    expect(addressOpen()).toBeNull();
  });

  it('closes on a tap outside it, and not on a tap inside', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const tap = (target: Element) => {
      act(() => {
        target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
        target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    };
    tap(found(tray(page).querySelector('h2')));
    expect(isOpen(page)).toBe(true);
    tap(tray(page));
    expect(isOpen(page)).toBe(false);
    expect(addressOpen()).toBeNull();
  });

  it('closes on Escape, which the browser does by closing the dialog', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    const open = tray(page);
    act(() => {
      open.removeAttribute('open');
      open.dispatchEvent(new Event('close'));
    });
    expect(isOpen(page)).toBe(false);
    expect(addressOpen()).toBeNull();
  });

  it('closes with its close button too', async () => {
    const page = await view({ state: { entities: [A, B, C], open: BADR } });
    await click(button(page, 'Close the event'));
    expect(isOpen(page)).toBe(false);
    expect(addressOpen()).toBeNull();
  });
});
