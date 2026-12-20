// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ComparisonResponse, NumrangeBounds, WeaveBand } from '@/shared/model';

import { polyfillDialog } from '../testing/dialog';
import { WINDOW_HEIGHT } from '../weave/scale';
import {
  between,
  comparison,
  event,
  exact,
  id,
  passage,
  weavePassages,
} from '../weave/testing/builders';

import { ASSUMED_ROW_HEIGHT, layoutStoryline } from './storyline';
import type { StorylineOptions } from './storyline';
import { StorylineCanvas, VIRTUAL_ROWS } from './storyline-canvas';
import type { CanvasPeriod, CanvasRange, StorylineCanvasProps } from './storyline-canvas';
import { KEY_EVENTS, releaseOne } from './testing/release-one';
import { WeaveV2View } from './weave-v2-view';
import type { WeaveV2ViewProps } from './weave-v2-view';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/navigation', () => ({
  usePathname: () => '/weaves/v2',
  useRouter: () => ({ push: vi.fn() }),
}));

beforeAll(polyfillDialog);

/** What the browser says of the window: a phone is under 720px wide, and the canvas has a width. */
let phone = false;
let canvasWidth = 1280;
beforeEach(() => {
  phone = false;
  canvasWidth = 1280;
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('719'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => canvasWidth,
  });
  window.history.replaceState(null, '', '/weaves/v2');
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
});

const NAMES = ['Muhammad', 'Abū Bakr', 'ʿUmar', 'ʿAlī', 'ʿUthmān', 'Khadījah'];
const lifeOf = (n: number) => ({
  id: id(n),
  name: NAMES[n - 1] ?? `Life ${String(n)}`,
  arabic: undefined,
  honorific: undefined,
  entityType: 'person' as const,
  honorificKey: null,
  avatarKey: null,
  isOngoing: false,
});
const livesOf = (response: ComparisonResponse) =>
  response.lanes.map((lane, at) => lifeOf(Number(lane.entityId.slice(-1)) || at + 1));

const [REVELATION, BADR] = [104, 112].map(id) as [string, string];
const PASSAGES = weavePassages({
  passages: [
    passage(1, '96:1-5', { eventNs: [104] }),
    passage(2, '74:1-7', { eventNs: [104] }),
    passage(3, 'Bukhari 3', { kind: 'hadith', eventNs: [104, 112] }),
    passage(4, '8:1', { eventNs: [112] }),
  ],
  events: [],
});
const NO_PASSAGES = weavePassages({ passages: [], events: [] });

const world = releaseOne(3);
const web = { phone: false, width: 1280, sharedOnly: false };

function canvasProps(extra: Partial<StorylineCanvasProps> = {}): StorylineCanvasProps {
  return {
    release: 5,
    comparison: world,
    lives: livesOf(world),
    passages: PASSAGES,
    sharedOnly: false,
    bands: [],
    open: null,
    readAs: null,
    target: null,
    periodHref: (eventId) => `/weaves/v2?period=${eventId}`,
    onOpen: vi.fn(),
    ...extra,
  };
}

function draw(extra: Partial<StorylineCanvasProps> = {}): HTMLElement {
  act(() => {
    root.render(<StorylineCanvas {...canvasProps(extra)} />);
  });
  return container;
}

/** What a test looked for and needs, or a failure that says it is not there. */
function found<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error('Not in the page.');
  }
  return value;
}

const rowButtons = (page: ParentNode) => [...page.querySelectorAll<HTMLElement>('ol button')];
const marks = (page: ParentNode, kind: 'dot' | 'knot') => [
  ...page.querySelectorAll(`circle[data-mark="${kind}"]`),
];
const layout = (response: ComparisonResponse, options: StorylineOptions = web) =>
  layoutStoryline({ comparison: response, lives: livesOf(response) }, options);

describe('the rows of the storyline', () => {
  it('is a button for each event of the layout, in time order, with its title in full and its date', () => {
    const page = draw();
    const expected = layout(world).rows;
    const buttons = rowButtons(page);
    expect(expected.length).toBeGreaterThan(15);
    expect(buttons).toHaveLength(expected.length);
    expected.forEach((row, at) => {
      const button = buttons[at];
      expect(button?.textContent).toContain(row.title);
      expect(button?.querySelector('.date')?.textContent).toContain(row.years?.ce);
    });
    // Nothing of a title is cut: it is the whole text of its element.
    expect(buttons[0]?.querySelector('span > span')?.textContent).toBe('Birth of the Prophet');
  });

  it('says the passage count of an event that has passages, and nothing of one that has none', () => {
    const page = draw();
    const rows = layout(world).rows;
    const buttonOf = (eventId: string) =>
      rowButtons(page)[rows.findIndex((row) => row.eventId === eventId)];
    expect(buttonOf(REVELATION)?.textContent).toContain('3 passages');
    expect(buttonOf(BADR)?.textContent).toContain('2 passages');
    expect(buttonOf(id(101))?.textContent).not.toContain('passage');
    expect(page.textContent).not.toContain('1 passages');
  });

  it('marks the rows of a band that is on with the passage marker, and leaves the others without', () => {
    const bands: WeaveBand[] = ['hadith'];
    const page = draw({ bands });
    const rows = layout(world).rows;
    const buttonOf = (eventId: string) =>
      rowButtons(page)[rows.findIndex((row) => row.eventId === eventId)];
    // Only the hadith are marked: Bukhari 3 is said at the first revelation and at Badr.
    expect(buttonOf(REVELATION)?.querySelector('svg')).not.toBeNull();
    expect(buttonOf(BADR)?.querySelector('svg')).not.toBeNull();
    expect(rowButtons(page).filter((button) => button.querySelector('svg'))).toHaveLength(2);
    act(() => {
      root.render(<StorylineCanvas {...canvasProps({ bands: [] })} />);
    });
    expect(container.querySelector('ol svg')).toBeNull();
    expect(container.textContent).toContain('3 passages');
  });

  it('draws no line under a date, on the web or on a phone (a window shows as dashed dots instead)', () => {
    const page = draw();
    expect(page.querySelector('.date ~ span')).toBeNull();
    expect(page.querySelector('[class*="range"]')).toBeNull();
    expect(page.querySelector('[data-mark="dot"][data-window]')).not.toBeNull();

    phone = true;
    canvasWidth = 375;
    act(() => {
      root.unmount();
      root = createRoot(container);
    });
    draw();
    expect(container.querySelector('.date ~ span')).toBeNull();
    // The date comes after the title in each row, which the phone's CSS puts on its own line under it.
    const first = rowButtons(container)[0];
    expect(first?.children[0]?.textContent).toBe('Birth of the Prophet');
    expect(first?.children[1]?.textContent).toBe('570 CE');
    // A stretch of years reads "between …" on a phone, and a day or a single year does not.
    const second = rowButtons(container)[1];
    expect(second?.children[0]?.textContent).toBe('Ḥilf al-Fuḍūl');
    expect(second?.children[1]?.textContent).toBe('between 588–590 CE');
  });

  it('keeps the web’s date to its years on one line, never the day-level words', () => {
    const page = draw();
    const dates = rowButtons(page).map((button) => button.querySelector('.date')?.textContent);
    expect(dates.slice(0, 3)).toEqual(['570 CE', '588–590 CE', '593–595 CE']);
    expect(dates.every((date) => !/sometime|between/i.test(date ?? ''))).toBe(true);
    expect(rowButtons(page)[1]?.textContent).not.toContain('between');
  });

  it('is bold for the selected row, which says so, and for a key event of the layout', () => {
    const page = draw({ open: BADR, keyEventIds: new Set(KEY_EVENTS) });
    const rows = layout(world).rows;
    const selected = page.querySelectorAll('ol button[aria-current="true"]');
    expect(selected).toHaveLength(1);
    expect(selected[0]).toBe(rowButtons(page)[rows.findIndex((row) => row.eventId === BADR)]);
    // The key events are the ones the layout is told of; with none nothing is key.
    const keyDots = marks(page, 'dot').filter((dot) => dot.hasAttribute('data-key'));
    expect(keyDots.length).toBeGreaterThan(0);
    act(() => {
      root.render(<StorylineCanvas {...canvasProps({ open: BADR })} />);
    });
    expect(marks(container, 'dot').filter((dot) => dot.hasAttribute('data-key'))).toHaveLength(0);
  });
});

describe('the threads, dots and knots of the storyline', () => {
  it('draws a dot for each life of an event of one life, and one knot for an event of several', () => {
    const page = draw();
    const { rows } = layout(world);
    expect(marks(page, 'dot')).toHaveLength(rows.reduce((sum, row) => sum + row.dots.length, 0));
    expect(marks(page, 'knot')).toHaveLength(rows.filter((row) => row.knot !== null).length);
    expect(marks(page, 'knot').length).toBeGreaterThan(0);
    // The dot of a date that is a window is dashed; the others are not.
    const windows = rows.filter((row) => row.window).reduce((sum, row) => sum + row.dots.length, 0);
    expect(marks(page, 'dot').filter((dot) => dot.hasAttribute('data-window'))).toHaveLength(
      windows,
    );
    expect(windows).toBeGreaterThan(0);
  });

  it('gives a knot the same radius for two lives and for three: 8 on the web and 7 on a phone', () => {
    const shared = (lives: number) =>
      comparison({
        lives: Array.from({ length: lives }, (_, at) => ({
          n: at + 1,
          born: between(-50, -40),
          died: between(900, 910),
        })),
        events: [event({ n: 100, start: between(100, 101) })],
        parts: Array.from({ length: lives }, (_, at) => [at + 1, 100] as const),
      });
    const radii = (response: ComparisonResponse) =>
      marks(draw({ comparison: response, lives: livesOf(response) }), 'knot').map((knot) =>
        knot.getAttribute('r'),
      );
    expect(radii(shared(2))).toEqual(['8']);
    expect(radii(shared(3))).toEqual(['8']);
    phone = true;
    canvasWidth = 375;
    act(() => {
      root.unmount();
      root = createRoot(container);
    });
    expect(radii(shared(2))).toEqual(['7']);
    expect(radii(shared(3))).toEqual(['7']);
  });

  it('draws a thread for each life, with its initial at the top, and dashes the frayed ends', () => {
    const page = draw();
    const threads = [...page.querySelectorAll('svg path')];
    expect(threads).toHaveLength(3);
    expect(page.querySelectorAll('svg text')).toHaveLength(3);
    expect([...page.querySelectorAll('svg text')].map((text) => text.textContent)).toEqual(
      layout(world).columns.map((column) => {
        const name = livesOf(world).find((life) => life.id === column.entityId)?.name ?? '';
        return name
          .replace(/[^A-Za-z]/, '')
          .charAt(0)
          .toUpperCase();
      }),
    );
    const frayed = layout(world).columns.reduce(
      (sum, column) =>
        sum +
        (column.thread?.frayedStart === true ? 1 : 0) +
        (column.thread?.frayedEnd === true ? 1 : 0),
      0,
    );
    expect(frayed).toBeGreaterThan(0);
    expect(page.querySelectorAll('svg line')).toHaveLength(frayed);
  });

  it('keeps the drawing out of the reach of a screen reader and out of the way of the rows', () => {
    const page = draw();
    expect(page.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(page.querySelectorAll('ol')).toHaveLength(1);
    expect(page.querySelector('ol')?.getAttribute('aria-label')).toBe(
      'Events of this weave, in time order',
    );
  });

  it('draws only knots when only the shared moments are asked for', () => {
    const page = draw({ sharedOnly: true });
    const { rows } = layout(world, { ...web, sharedOnly: true });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(layout(world).rows.length);
    expect(rowButtons(page)).toHaveLength(rows.length);
    expect(marks(page, 'dot')).toHaveLength(0);
    expect(marks(page, 'knot')).toHaveLength(rows.length);
  });

  it('rings the selected row’s knot in rubric', () => {
    // The pane beside the canvas has avatars of its own, which are circles too.
    const ring = 'svg:not(aside svg) circle:not([data-mark])';
    const page = draw({ open: BADR });
    expect(page.querySelectorAll(ring)).toHaveLength(1);
    expect(draw({ open: id(101) }).querySelectorAll(ring)).toHaveLength(1);
  });
});

describe('the gaps and the periods of the storyline', () => {
  it('draws the threads as thick as the layout says', () => {
    const page = draw();
    expect(layout(world).threadWidth).toBe(3);
    expect(found(page.querySelector<SVGElement>('svg')).style.getPropertyValue('--thread')).toBe(
      '3',
    );
    phone = true;
    canvasWidth = 375;
    act(() => {
      root.unmount();
      root = createRoot(container);
    });
    const small = draw();
    const thread = layout(world, { phone: true, width: 375, sharedOnly: false }).threadWidth;
    expect(found(small.querySelector<SVGElement>('svg')).style.getPropertyValue('--thread')).toBe(
      String(thread),
    );
  });

  it('writes each gap of two years or more as "N years" between the rows', () => {
    const page = draw();
    const { gaps } = layout(world);
    expect(gaps.length).toBeGreaterThan(0);
    const written = [...page.querySelectorAll('p')].map((gap) => gap.textContent);
    expect(written).toEqual(gaps.map((gap) => `${String(gap.years)} years`));
  });

  it('writes each period’s name, years and events at the right edge on the web, with a link to it', () => {
    const page = draw();
    const { bands } = layout(world);
    expect(bands.length).toBeGreaterThan(1);
    expect(bands.every((band) => !band.narrow)).toBe(true);
    for (const band of bands) {
      expect(page.textContent).toContain(band.name);
      expect(page.textContent).toContain(`${String(band.eventCount)} event`);
    }
    const links = [...page.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual(bands.map(() => 'See this period ›'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      bands.map((band) => `/weaves/v2?period=${band.eventId}`),
    );
  });

  it('is a strip down the left edge under 760px, the name and years written in it, and the strip is the link', () => {
    canvasWidth = 700;
    const page = draw();
    const { bands } = layout(world, { ...web, width: 700 });
    expect(bands.every((band) => band.narrow)).toBe(true);
    const links = [...page.querySelectorAll('a')];
    expect(links).toHaveLength(bands.length);
    links.forEach((link, at) => {
      expect(link.textContent).toContain(bands[at]?.name);
      expect(link.getAttribute('href')).toBe(`/weaves/v2?period=${bands[at]?.eventId ?? ''}`);
    });
    expect(page.textContent).not.toContain('See this period');
  });

  it('draws a phone’s strips too, whatever the width', () => {
    phone = true;
    canvasWidth = 375;
    const page = draw();
    expect([...page.querySelectorAll('a')]).toHaveLength(
      layout(world, { phone: true, width: 375, sharedOnly: false }).bands.length,
    );
    expect(page.textContent).not.toContain('See this period');
  });
});

describe('one period of the storyline', () => {
  const [MEDINAN, MECCAN] = [203, 202].map(id) as [string, string];
  const years = { ce: '622–632 CE', ah: null };
  const periodProps = (extra: Partial<CanvasPeriod> = {}): CanvasPeriod => ({
    eventId: MEDINAN,
    name: 'Medinan period',
    years,
    showAllHref: '/weaves/v2?entities=all',
    previous: { name: 'Meccan period', href: '/weaves/v2?period=meccan' },
    next: { name: 'Caliphate', href: '/weaves/v2?period=caliphate' },
    everyone: { href: '/weaves/v2?period=medinan&everyone=1', count: 12 },
    ...extra,
  });
  const inPeriod = layout(world, { ...web, period: MEDINAN });
  const drawnPeriod = (extra: Partial<StorylineCanvasProps> = {}) =>
    draw({ period: periodProps(), ...extra });
  const mightFallList = (page: ParentNode) =>
    found(
      page.querySelector<HTMLElement>('ol[aria-label="Events that might fall in this period"]'),
    );

  it('has the certain events as rows and the ones that only overlap the period as "might fall" rows', () => {
    expect(inPeriod.rows.map((row) => row.title)).toEqual([
      'Battle of Badr',
      'Battle of Uḥud',
      'Conquest of Mecca',
    ]);
    expect(inPeriod.maybe).toHaveLength(5);
    const page = drawnPeriod();
    const lists = [...page.querySelectorAll('ol')];
    expect(lists.map((list) => list.querySelectorAll('button').length)).toEqual([3, 5]);
    expect(
      rowButtons(page).map((button) => button.querySelector('.title, span span')?.textContent),
    ).toEqual([...inPeriod.rows, ...inPeriod.maybe].map((row) => row.title));
  });

  it('counts the certain and the might-fall events in the header, with the period’s name and years', () => {
    const page = drawnPeriod();
    const head = found(page.querySelector('header'));
    expect(found(head.querySelector('h2')).textContent).toBe('Medinan period');
    expect(head.textContent).toContain('622–632 CE · 3 events · 5 might fall here');
    // Nothing about them when none might fall, and no years when the period has none.
    const lone = comparison({
      lives: [{ n: 1, born: exact(0), died: exact(400) }],
      events: [event({ n: 101, title: 'Inside', start: exact(150) })],
      parts: [[1, 101]],
      periods: [
        event({
          n: 200,
          title: 'A period',
          kind: 'duration',
          displayClass: 'period',
          start: between(100, 101),
          end: between(199, 200),
        }),
      ],
    });
    const bare = drawnPeriod({
      comparison: lone,
      lives: livesOf(lone),
      period: periodProps({ eventId: id(200), years: null }),
    });
    expect(found(bare.querySelector('header p')).textContent).toBe('1 event');
    expect(bare.querySelector('h3')).toBeNull();
    expect(bare.querySelectorAll('ol')).toHaveLength(1);
  });

  it('draws the header band and a "Show all" link to the address it was given, and no period bands or strips', () => {
    const page = drawnPeriod();
    expect(inPeriod.bands).toEqual([]);
    const links = [...page.querySelectorAll('a')].map((link) => link.textContent);
    expect(links).toEqual(['Everyone’s events (12)', 'Show all', '‹ Meccan period', 'Caliphate ›']);
    expect(
      found(
        [...page.querySelectorAll('a')].find(
          (link) => link.textContent === 'Everyone’s events (12)',
        ),
      ).getAttribute('href'),
    ).toBe('/weaves/v2?period=medinan&everyone=1');
    expect(page.textContent).not.toContain('See this period');
    expect(
      found(
        [...page.querySelectorAll('a')].find((link) => link.textContent === 'Show all'),
      ).getAttribute('href'),
    ).toBe('/weaves/v2?entities=all');
    // The rows begin under the header band.
    expect(inPeriod.head).toBe(72);
    expect(inPeriod.rows[0]?.y).toBe(104);
  });

  it('puts the rule and "Might fall in this period (5)" between the woven rows and the might-fall rows', () => {
    const page = drawnPeriod();
    const heading = found(page.querySelector('h3'));
    expect(heading.textContent).toBe('Might fall in this period (5)');
    expect(Number.parseFloat(heading.style.top)).toBeCloseTo(inPeriod.maybeRule ?? NaN, 2);
    const [woven, might] = [...page.querySelectorAll('ol')];
    expect(found(woven).compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(heading.compareDocumentPosition(found(might))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(Number.parseFloat(found(might).querySelector('li')?.style.top ?? '')).toBeCloseTo(
      inPeriod.maybe[0]?.y ?? NaN,
      2,
    );
  });

  it('gives each might-fall row dashed dots on its lives’ columns, and its window in words', () => {
    const page = drawnPeriod();
    const dots = inPeriod.maybe.flatMap((row) => row.dots);
    const dashed = [...page.querySelectorAll('circle[data-mark="dot"][data-window]')];
    expect(dots.length).toBe(11);
    expect(dashed).toHaveLength(dots.length);
    // The woven rows of this period are dated exactly: none of their dots is dashed.
    expect(inPeriod.rows.every((row) => !row.window)).toBe(true);
    expect(page.querySelectorAll('circle[data-mark="knot"]')).toHaveLength(inPeriod.rows.length);
    const buttons = [...mightFallList(page).querySelectorAll('button')];
    expect(buttons[0]?.textContent).toContain('between 612–622 CE');
    expect(buttons[2]?.textContent).toContain('622 CE');
    expect(buttons[2]?.textContent).not.toContain('between');
  });

  it('opens the event of a might-fall row, and the arrow keys go on from the last woven row into them', () => {
    const onOpen = vi.fn();
    const page = drawnPeriod({ onOpen });
    const buttons = rowButtons(page);
    act(() => {
      found(buttons[3]).click();
    });
    expect(onOpen).toHaveBeenCalledWith(inPeriod.maybe[0]?.eventId);
    const last = found(buttons[2]);
    last.focus();
    act(() => {
      last.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    });
    expect(document.activeElement).toBe(buttons[3]);
    // The open might-fall row is the selected one.
    const selected = drawnPeriod({ open: inPeriod.maybe[1]?.eventId ?? null });
    expect(selected.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
    expect(rowButtons(selected)[4]?.getAttribute('aria-current')).toBe('true');
  });

  it('puts the links to the periods either side at the bottom, and leaves out the one at an end', () => {
    const page = drawnPeriod();
    const nav = found(page.querySelector('nav'));
    expect([...nav.querySelectorAll('a')].map((link) => link.textContent)).toEqual([
      '‹ Meccan period',
      'Caliphate ›',
    ]);
    expect([...nav.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/weaves/v2?period=meccan',
      '/weaves/v2?period=caliphate',
    ]);
    expect(found(page.querySelector('ol')).compareDocumentPosition(nav)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    const first = drawnPeriod({ period: periodProps({ eventId: MECCAN, previous: null }) });
    expect([...first.querySelectorAll('nav a')].map((link) => link.textContent)).toEqual([
      'Caliphate ›',
    ]);
    const last = drawnPeriod({ period: periodProps({ next: null }) });
    expect([...last.querySelectorAll('nav a')].map((link) => link.textContent)).toEqual([
      '‹ Meccan period',
    ]);
    const alone = drawnPeriod({ period: periodProps({ previous: null, next: null }) });
    expect(alone.querySelector('nav')).toBeNull();
  });

  it('has none of this without a period', () => {
    const page = draw();
    expect(page.querySelector('header')).toBeNull();
    expect(page.querySelector('nav')).toBeNull();
    expect(page.querySelector('h3')).toBeNull();
    expect(layout(world).head).toBeNull();
  });
});

describe('a range of years of the storyline', () => {
  /** Release 1's days, as its builders count them: 1 Muharram 1 AH is day 0, and a CE year is 365.2425 days. */
  const dayOf = (year: number) => Math.round((year - 622.54) * 365.2425);
  /** "To 609 CE": open at the start, and 609 CE counted in full, so it ends where 610 CE begins. */
  const upTo610: NumrangeBounds = between(null, dayOf(610));
  const rangeProps = (extra: Partial<CanvasRange> = {}): CanvasRange => ({
    title: { ah: null, ce: 'Up to 609 CE' },
    extent: upTo610,
    showAllHref: '/weaves/v2?entities=all',
    everyone: { href: '/weaves/v2?until=609%20CE&everyone=1', count: 9 },
    ...extra,
  });
  const inRange = layout(world, { ...web, range: upTo610 });
  const drawnRange = (extra: Partial<StorylineCanvasProps> = {}) =>
    draw({ range: rangeProps(), ...extra });

  it('has the events before the end as rows, and the one whose window crosses it under "Might fall in these years"', () => {
    expect(inRange.rows.map((row) => row.title)).toEqual([
      'Birth of the Prophet',
      'Ḥilf al-Fuḍūl',
      'Marriage to Khadījah',
    ]);
    expect(inRange.maybe.map((row) => row.title)).toEqual(['The first revelation']);
    const page = drawnRange();
    const heading = found(page.querySelector('h3'));
    expect(heading.textContent).toBe('Might fall in these years (1)');
    expect(
      page.querySelector('ol[aria-label="Events that might fall in these years"] button'),
    ).not.toBeNull();
    expect(page.querySelector('ol[aria-label="Events that might fall in this period"]')).toBeNull();
  });

  it('titles the header with the years in both calendars, and counts the rows drawn', () => {
    const page = drawnRange({
      range: rangeProps({ title: { ah: '1 AH – 10 AH', ce: '622 CE – 632 CE' } }),
    });
    const head = found(page.querySelector('header'));
    expect(found(head.querySelector('h2')).querySelector('.date-ah')?.textContent).toBe(
      '1 AH – 10 AH',
    );
    expect(found(head.querySelector('h2')).querySelector('.date-ce')?.textContent).toBe(
      '622 CE – 632 CE',
    );
    expect(found(head.querySelector('p')).textContent).toBe('3 events · 1 might fall here');
    expect(found(head.querySelector('p')).textContent).toContain(
      `${String(inRange.rows.length)} events`,
    );
    const bare = drawnRange();
    expect(found(bare.querySelector('header h2')).textContent).toBe('Up to 609 CE');
  });

  it('has Show all, and no links to other periods, no period bands and no strips', () => {
    const page = drawnRange();
    expect(inRange.bands).toEqual([]);
    expect([...page.querySelectorAll('a')].map((link) => link.textContent)).toEqual([
      'Everyone’s events (9)',
      'Show all',
    ]);
    expect(
      found(
        [...page.querySelectorAll('a')].find((link) => link.textContent === 'Show all'),
      ).getAttribute('href'),
    ).toBe('/weaves/v2?entities=all');
    expect(page.querySelector('nav')).toBeNull();
    expect(page.textContent).not.toContain('See this period');
    expect(inRange.head).toBe(72);
    expect(inRange.rows[0]?.y).toBe(104);
  });
});

describe('what the storyline leaves out', () => {
  it('has no zoom control, reading line, crowd pill, hidden-labels note or Spread them out', () => {
    const text = draw().textContent;
    for (const word of [
      'Zoom',
      'zoom',
      'Spread them out',
      'events close together',
      'left out for want of room',
    ]) {
      expect(text).not.toContain(word);
    }
    expect(container.querySelector('[aria-label="Zoom"]')).toBeNull();
    expect(container.querySelector('[role="separator"]')).toBeNull();
    // Nothing but the rows and the period links takes a click.
    expect(container.querySelectorAll('button')).toHaveLength(layout(world).rows.length);
  });
});

describe('a row', () => {
  it('opens its event when it is clicked', () => {
    const onOpen = vi.fn();
    const page = draw({ onOpen });
    const rows = layout(world).rows;
    act(() => {
      rowButtons(page)[rows.findIndex((row) => row.eventId === BADR)]?.click();
    });
    expect(onOpen).toHaveBeenCalledWith(BADR);
  });

  it('moves focus to the row after it on the down arrow and to the one before on the up arrow', () => {
    const page = draw();
    const buttons = rowButtons(page);
    const press = (from: HTMLElement, key: string) => {
      from.focus();
      act(() => {
        from.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      });
    };
    press(found(buttons[3]), 'ArrowDown');
    expect(document.activeElement).toBe(buttons[4]);
    press(found(buttons[4]), 'ArrowUp');
    expect(document.activeElement).toBe(buttons[3]);
    // At either end it stays where it is.
    press(found(buttons[0]), 'ArrowUp');
    expect(document.activeElement).toBe(buttons[0]);
    const last = found(buttons.at(-1));
    press(last, 'ArrowDown');
    expect(document.activeElement).toBe(last);
    // Other keys do nothing.
    press(found(buttons[1]), 'ArrowRight');
    expect(document.activeElement).toBe(buttons[1]);
  });
});

describe('rows sized by their text (M100)', () => {
  /** The page's rows are where the layout says (the page writes them to a few digits). */
  const expectCentres = (page: ParentNode, ys: readonly number[]) => {
    const written = tops(page);
    expect(written).toHaveLength(ys.length);
    written.forEach((y, at) => {
      expect(y).toBeCloseTo(ys[at] ?? NaN, 1);
    });
  };
  const phoneOptions = { phone: true, width: 375, sharedOnly: false };
  const tops = (page: ParentNode) =>
    [...page.querySelectorAll<HTMLElement>('ol li')].map((item) =>
      Number.parseFloat(item.style.top),
    );

  it('lays a phone out with two lines a row before the rows are measured, so none is closer than that', () => {
    phone = true;
    canvasWidth = 375;
    const page = draw();
    const ys = tops(page);
    expect(ys.length).toBeGreaterThan(3);
    ys.slice(1).forEach((y, at) => {
      expect(y - (ys[at] ?? 0)).toBeGreaterThanOrEqual(ASSUMED_ROW_HEIGHT.phone);
    });
    const assumed = layout(world, { ...phoneOptions, rowHeights: new Map() });
    expectCentres(
      page,
      assumed.rows.map((row) => row.y),
    );
  });

  it('lays the web out as before', () => {
    expectCentres(
      draw(),
      layout(world).rows.map((row) => row.y),
    );
  });

  it('tightens to the heights it measures, and gives each row its height', () => {
    phone = true;
    canvasWidth = 375;
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ top: 100, bottom: 133 }) as DOMRect);
    const page = draw();
    rect.mockRestore();
    const measured = new Map(layout(world).rows.map((row) => [row.eventId, 33]));
    const expected = layout(world, { ...phoneOptions, rowHeights: measured });
    expectCentres(
      page,
      expected.rows.map((row) => row.y),
    );
    const assumed = layout(world, { ...phoneOptions, rowHeights: new Map() });
    expect(tops(page).at(-1)).toBeLessThan(assumed.rows.at(-1)?.y ?? 0);
  });
});

describe('scrolling', () => {
  it('opens scrolled to the row of the event asked for, a third of the window down', () => {
    const page = draw({ target: BADR });
    const row = layout(world).rows.find((one) => one.eventId === BADR);
    // jsdom has no window height, so the row is at the top.
    expect(row?.y).toBeGreaterThan(0);
    expect(found(page.firstElementChild).scrollTop).toBe(row?.y);
  });

  it('stays at the top for an event that is not a row', () => {
    const page = draw({ target: id(999) });
    expect(found(page.firstElementChild).scrollTop).toBe(0);
  });
});

describe('a long weave', () => {
  const COUNT = VIRTUAL_ROWS + 100;
  const long = comparison({
    lives: [{ n: 1, born: between(-50, -40), died: between(90_000, 90_010) }],
    events: Array.from({ length: COUNT }, (_, at) =>
      event({ n: 100 + at, title: `Event ${String(at)}`, start: between(at * 10, at * 10 + 1) }),
    ),
    parts: Array.from({ length: COUNT }, (_, at) => [1, 100 + at] as const),
  });
  const props = { comparison: long, lives: [lifeOf(1)], passages: NO_PASSAGES };

  it('draws only the rows near the view, and all of a weave of 300 rows or fewer', () => {
    const page = draw(props);
    const drawn = rowButtons(page);
    expect(layout(long).rows).toHaveLength(COUNT);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(COUNT / 4);
    expect(drawn[0]?.textContent).toContain('Event 0');
    expect(marks(page, 'dot').length).toBe(drawn.length);
    // The plane keeps its whole height, so the scrollbar and every position stay where they are.
    expect(parseFloat(found(page.querySelector('ol')?.parentElement).style.height)).toBeCloseTo(
      layout(long).height,
      0,
    );
    expect(rowButtons(draw()).length).toBe(layout(world).rows.length);
  });

  it('draws the rows that scrolling brings near, and the screen of rows the open row keeps', () => {
    const page = draw({ ...props, open: id(100 + COUNT - 1) });
    const scroller = found(page.firstElementChild);
    const texts = () => rowButtons(page).map((button) => button.textContent);
    // The open row is always drawn, though it is far away.
    expect(texts().some((text) => text.includes(`Event ${String(COUNT - 1)}`))).toBe(true);
    expect(texts().some((text) => text.includes('Event 200'))).toBe(false);
    const row200 = layout(long).rows[200];
    act(() => {
      scroller.scrollTop = (row200?.y ?? 0) - WINDOW_HEIGHT / 2;
      scroller.dispatchEvent(new Event('scroll'));
    });
    expect(texts().some((text) => text.includes('Event 200'))).toBe(true);
    expect(texts().some((text) => text.includes('Event 0'))).toBe(false);
  });

  it('moves focus with the arrow keys to a row that is not drawn yet, and draws it', () => {
    const page = draw(props);
    const last = found(rowButtons(page).at(-1));
    const at = Number(last.dataset.row);
    expect(at).toBeLessThan(COUNT - 1);
    last.focus();
    act(() => {
      last.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      );
    });
    const next = rowButtons(page).find((button) => button.dataset.row === String(at + 1));
    expect(next?.textContent).toContain(`Event ${String(at + 1)}`);
    expect(document.activeElement).toBe(next);
    act(() => {
      next?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
    });
    expect(document.activeElement).toBe(rowButtons(page).find((b) => b.dataset.row === String(at)));
  });

  it('says each drawn row’s place among all of them', () => {
    const page = draw({ ...props, target: id(150) });
    const items = [...page.querySelectorAll('ol > li')];
    expect(items.every((item) => item.getAttribute('aria-setsize') === String(COUNT))).toBe(true);
    expect(items[0]?.getAttribute('aria-posinset')).not.toBe('1');
  });
});

describe('weave v2’s view of the storyline', () => {
  const [A, B, C] = [1, 2, 3].map(id) as [string, string, string];
  /** The view as the page opens it: each call is a fresh mount, with the state its address gives. */
  function view(extra: Partial<WeaveV2ViewProps> = {}): HTMLElement {
    act(() => {
      root.unmount();
    });
    root = createRoot(container);
    act(() => {
      root.render(
        <WeaveV2View
          release={5}
          pinned={null}
          title="3 lives"
          state={{ entities: [A, B, C] }}
          lives={livesOf(world)}
          allLives={[]}
          period={null}
          busiest={[]}
          comparison={world}
          undated={{ events: [], participations: [] }}
          passages={NO_PASSAGES}
          share={<button type="button">Share</button>}
          {...extra}
        />,
      );
    });
    return container;
  }
  const hrefOf = (page: ParentNode, text: string) =>
    [...page.querySelectorAll('a')].find((link) => link.textContent === text)?.getAttribute('href');

  it('marks a row selected when it is clicked, and writes the event to the address as open=', () => {
    const page = view();
    expect(page.querySelector('[aria-current="true"]')).toBeNull();
    const rows = layout(world).rows;
    const at = rows.findIndex((row) => row.eventId === BADR);
    act(() => {
      found(rowButtons(page)[at]).click();
    });
    expect(rowButtons(page)[at]?.getAttribute('aria-current')).toBe('true');
    expect(page.querySelectorAll('ol [aria-current="true"]')).toHaveLength(1);
    expect(window.location.pathname + window.location.search).toBe(
      `/weaves/v2?entities=${A},${B},${C}&open=${BADR}`,
    );
    // Another row takes the selection, and the address follows it.
    act(() => {
      found(rowButtons(page)[0]).click();
    });
    expect(page.querySelectorAll('ol [aria-current="true"]')).toHaveLength(1);
    expect(window.location.search).toContain(`open=${id(101)}`);
    expect(window.location.search).not.toContain(BADR);
  });

  it('opens with the row of the address selected, and scrolled to, whether it is open= or cursor=', () => {
    const rows = layout(world).rows;
    const opened = view({ state: { entities: [A, B, C], open: BADR } });
    expect(
      rowButtons(opened)[rows.findIndex((row) => row.eventId === BADR)]?.getAttribute(
        'aria-current',
      ),
    ).toBe('true');
    const row = rows.find((one) => one.eventId === BADR);
    const scroller = found(opened.querySelector('ol')?.parentElement?.parentElement);
    expect(scroller.scrollTop).toBe(row?.y);
    // The cursor scrolls to a row without selecting it.
    const at = view({ state: { entities: [A, B, C], eventId: id(113) } });
    expect(at.querySelector('ol [aria-current="true"]')).toBeNull();
    expect(found(at.querySelector('ol')?.parentElement?.parentElement).scrollTop).toBe(
      rows.find((one) => one.eventId === id(113))?.y,
    );
  });

  it('keeps the lives, the open event and who it is read as in the way back to the current weave', () => {
    const page = view({
      pinned: 3,
      state: { entities: [A, B, C], open: BADR, as: B, eventId: id(113) },
    });
    expect(hrefOf(page, 'Open the older weave')).toBe(
      `/r/5/weave?entities=${A},${B},${C}&mode=lanes&cursor=event:${id(113)}&open=${BADR}&as=${B}`,
    );
    // The row that is clicked is in it at once.
    const at = layout(world).rows.findIndex((row) => row.eventId === id(101));
    act(() => {
      found(rowButtons(page)[at]).click();
    });
    expect(hrefOf(page, 'Open the older weave')).toContain(`open=${id(101)}`);
  });

  it('opens the current weave with the period’s busiest people when a period was opened with no lives', () => {
    const page = view({ state: { period: id(201) }, busiest: [B, A] });
    expect(hrefOf(page, 'Open the older weave')).toBe(`/r/5/weave?entities=${B},${A}&mode=lanes`);
  });

  it('turns Shared moments only on in the View menu, and the storyline shows knots only', () => {
    const page = view();
    const all = rowButtons(page).length;
    const toggle = () =>
      found(
        [...page.querySelectorAll<HTMLElement>('button[aria-pressed]')].find(
          (button) => button.textContent === 'Shared moments only',
        ),
      );
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    act(() => {
      toggle().click();
    });
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(rowButtons(page).length).toBeLessThan(all);
    expect(marks(page, 'dot')).toHaveLength(0);
    expect(window.location.search).toContain('shared=1');
    act(() => {
      toggle().click();
    });
    expect(rowButtons(page)).toHaveLength(all);
    expect(window.location.search).not.toContain('shared');
  });

  it('turns the Revelation and Hadith bands on in the View menu, in the address and on the rows', () => {
    const page = view({ passages: PASSAGES });
    const band = (name: string) =>
      found(
        [...page.querySelectorAll<HTMLElement>('button[aria-pressed]')].find(
          (button) => button.textContent === name,
        ),
      );
    expect(page.querySelector('ol svg')).toBeNull();
    act(() => {
      band('Hadith').click();
    });
    expect(band('Hadith').getAttribute('aria-pressed')).toBe('true');
    expect(page.querySelectorAll('ol svg')).toHaveLength(2);
    act(() => {
      band('Revelation').click();
    });
    expect(window.location.search).toContain('bands=revelation,hadith');
    act(() => {
      band('Hadith').click();
    });
    expect(window.location.search).toContain('bands=revelation');
    expect(window.location.search).not.toContain('hadith');
  });

  describe('of one period', () => {
    const [MECCAN, MEDINAN, CALIPHATE] = [202, 203, 204].map(id) as [string, string, string];
    const meccan = { id: MECCAN, name: 'Meccan period' };
    const caliphate = { id: CALIPHATE, name: 'Caliphate' };
    const inMedinan = (extra: Partial<WeaveV2ViewProps> = {}) =>
      view({
        period: {
          id: MEDINAN,
          name: 'Medinan period',
          years: null,
          previous: meccan,
          next: caliphate,
          everyone: 12,
        },
        ...extra,
      });
    const linksOf = (page: ParentNode) =>
      Object.fromEntries(
        [...page.querySelectorAll('a')].map((link) => [
          link.textContent,
          link.getAttribute('href'),
        ]),
      );

    it('is the period’s header over its rows, and Show all goes to the same lives without the period', () => {
      const page = inMedinan({
        state: { entities: [A, B, C], period: MEDINAN, dates: 'ce', ages: 'solar' },
      });
      expect(found(page.querySelector('header h2')).textContent).toBe('Medinan period');
      expect(linksOf(page)['Show all']).toBe(
        `/weaves/v2?entities=${A},${B},${C}&dates=ce&ages=solar`,
      );
      expect(rowButtons(page)).toHaveLength(8);
    });

    it('has "Everyone\u2019s events (K)" for the period, which keeps its lives and display choices and sets everyone=1', () => {
      const named = inMedinan({
        pinned: 3,
        state: {
          entities: [B, A],
          period: MEDINAN,
          dates: 'ce',
          open: BADR,
          as: A,
        },
      });
      expect(linksOf(named)['Everyone\u2019s events (12)']).toBe(
        `/weaves/v2?entities=${B},${A}&period=${MEDINAN}&everyone=1&dates=ce&release=3`,
      );
      // With no lives named, the link names none: the weave it goes back to opens the period's own busiest people.
      const alone = inMedinan({ state: { period: MEDINAN }, busiest: [A, B, C] });
      expect(linksOf(alone)['Everyone\u2019s events (12)']).toBe(
        `/weaves/v2?period=${MEDINAN}&everyone=1`,
      );
    });

    it('keeps the lives that are drawn in Show all when they came from the period’s busiest people', () => {
      const page = inMedinan({ state: { period: MEDINAN }, busiest: [A, B, C] });
      expect(linksOf(page)['Show all']).toBe(`/weaves/v2?entities=${A},${B},${C}`);
    });

    it('keeps the lives as the address named them in the links to the periods either side', () => {
      const named = inMedinan({
        pinned: 3,
        state: { entities: [B, A], period: MEDINAN, dates: 'ce', open: BADR },
      });
      expect(linksOf(named)['‹ Meccan period']).toBe(
        `/weaves/v2?entities=${B},${A}&period=${MECCAN}&dates=ce&release=3`,
      );
      expect(linksOf(named)['Caliphate ›']).toBe(
        `/weaves/v2?entities=${B},${A}&period=${CALIPHATE}&dates=ce&release=3`,
      );
    });

    it('drops the lives from them when the lives were the period’s busiest people, so the next period has its own', () => {
      const page = inMedinan({ state: { period: MEDINAN }, busiest: [A, B, C] });
      expect(linksOf(page)['‹ Meccan period']).toBe(`/weaves/v2?period=${MECCAN}`);
      expect(linksOf(page)['Caliphate ›']).toBe(`/weaves/v2?period=${CALIPHATE}`);
    });

    it('leaves out the link at the first and at the last period', () => {
      const first = inMedinan({
        period: {
          id: MECCAN,
          name: 'Meccan period',
          years: null,
          previous: null,
          next: caliphate,
          everyone: 3,
        },
      });
      expect(Object.keys(linksOf(first)).slice(-2)).toEqual(['Show all', 'Caliphate ›']);
      const last = inMedinan({
        period: {
          id: CALIPHATE,
          name: 'Caliphate',
          years: null,
          previous: meccan,
          next: null,
          everyone: 3,
        },
      });
      expect(Object.keys(linksOf(last)).slice(-2)).toEqual(['Show all', '‹ Meccan period']);
    });

    it('draws no period bands, and keeps the links to a period’s weave for the whole lives', () => {
      expect(Object.keys(linksOf(inMedinan()))).not.toContain('See this period ›');
      expect(Object.keys(linksOf(view()))).toContain('See this period ›');
    });
  });

  describe('of a range of years', () => {
    const linksOf = (page: ParentNode) =>
      Object.fromEntries(
        [...page.querySelectorAll('a')].map((link) => [
          link.textContent,
          link.getAttribute('href'),
        ]),
      );
    const extent = between(null, 0);
    const inRange = (extra: Partial<WeaveV2ViewProps> = {}) =>
      view({
        range: { title: { ah: null, ce: 'Up to 622 CE' }, extent, everyone: 4 },
        state: { entities: [A, B, C], until: '622 CE', dates: 'ce' },
        ...extra,
      });

    it('is the header of the years over their rows, and Show all drops the years and keeps the lives and display choices', () => {
      const page = inRange({
        state: { entities: [A, B, C], until: '622 CE', dates: 'ce', ages: 'solar' },
      });
      expect(found(page.querySelector('header h2')).textContent).toBe('Up to 622 CE');
      const show = found(
        [...page.querySelectorAll('a')].find((link) => link.textContent === 'Show all'),
      );
      expect(show.getAttribute('href')).toBe(
        `/weaves/v2?entities=${A},${B},${C}&dates=ce&ages=solar`,
      );
      expect(page.querySelector('nav')).toBeNull();
    });

    it('has "Everyone\u2019s events (K)" for the years, keeping them and the lives as named', () => {
      const page = inRange({
        state: { entities: [A, B, C], since: '1 AH', until: '10 AH', ages: 'solar' },
      });
      expect(linksOf(page)['Everyone\u2019s events (4)']).toBe(
        `/weaves/v2?entities=${A},${B},${C}&since=1%20AH&until=10%20AH&everyone=1&ages=solar`,
      );
    });

    it('keeps the years, with the lives drawn, in the addresses of the toolbar', () => {
      const page = inRange({
        state: { until: '622 CE' },
        busiest: [A, B, C],
        lives: livesOf(world),
      });
      const list = found(
        [...page.querySelectorAll('a')].find((link) => link.textContent === 'List'),
      );
      expect(list.getAttribute('href')).toBe(
        `/weaves/v2?entities=${A},${B},${C}&until=622%20CE&view=list`,
      );
    });

    it('writes the years into the address as the view changes, as it writes the period', () => {
      const page = inRange({ state: { entities: [A, B, C], since: '1 AH', until: '10 AH' } });
      const toggle = found(
        [...page.querySelectorAll<HTMLElement>('button[aria-pressed]')].find(
          (button) => button.textContent === 'Shared moments only',
        ),
      );
      act(() => {
        toggle.click();
      });
      expect(window.location.search).toBe(
        `?entities=${A},${B},${C}&since=1%20AH&until=10%20AH&shared=1`,
      );
    });
  });

  it('draws the list, with every event the storyline draws, for view=list', () => {
    const page = view({ state: { entities: [A, B, C], view: 'list' } });
    expect(page.querySelector('table')).not.toBeNull();
    expect(page.querySelector('ol')).toBeNull();
    const titles = [...page.querySelectorAll('tbody a')].map((link) => link.textContent);
    expect(titles).toEqual(layout(world).rows.map((row) => row.title));
  });
});
