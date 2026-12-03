import { axisTicks, hijriTicks } from '@/shared/calendar';
import type {
  ComparisonResponse,
  ComparisonState,
  DateNote,
  EventSummary,
  NumrangeBounds,
} from '@/shared/model';

import { wordsOf } from './date-words';
import type { Words } from './date-words';
import { driftKeys, pathOf, xAt } from './drift';
import type { Key, Pull } from './drift';
import { extentOf, markOf, occupancyOf } from './marks';
import type { Mark } from './marks';
import { FIT_HEIGHT, WINDOW_HEIGHT, createScale, zoomToFit } from './scale';
import type { TimeScale } from './scale';

/**
 * The geometry of a weave canvas, from the response of the comparison (plan 10.1 to 10.3 and
 * the `Main` board). It is pure: no React, no browser. Time runs down the page, in pixels, by one
 * scale shared by every thread, band, and tick (invariant 4). Across the page, `x` is in lane
 * units: a lane is `LANE_UNITS` wide, and CSS decides how many pixels that is on a phone and on
 * a desk, so the same layout serves both.
 *
 * Nothing here dates anything. A window is drawn over every moment it could be, an open side
 * runs to the edge of the canvas and says so, and no mark has a midpoint.
 */
export const LANE_UNITS = 100;
/** The distance between neighbouring beads of a shared event, in lane units. */
export const STITCH_SPACING = 24;
/** The seven pigments of the design cycle through the lives. */
export const PIGMENTS = 7;

/** Smallest heights, in pixels: a bead is a dot even for a day, a band stays visible. */
const MIN_BEAD = 10;
const MIN_BAND = 14;
/** A thread is held at a shared event a little beyond the bead, in pixels. */
const HOLD_MARGIN = 9;
const LABEL_HEIGHT = 24;
/** A label that also names each life's part is taller. */
const ROLE_LABEL_HEIGHT = 44;
/** A label may sit this far below its bead before it is left out for want of room. */
const MAX_LABEL_PUSH = 40;
/**
 * Ticks are about this many pixels apart at the least (a month is up to a tenth shorter than the
 * average one): the zoom level picks how fine they are (W4b).
 */
const MIN_TICK_SPACING = 20;
/** Zoomed in this far (about 100 pixels to a year), a label says what each life did (W4b, M5b). */
const ROLES_AT_SECONDS_PER_PIXEL = 320_000n;

export interface Range {
  readonly y0: number;
  readonly y1: number;
}

/** A vertical stretch of the canvas: the whole window, which sides are open, and what is certain. */
export interface Band extends Range {
  /** Open toward earlier: runs to the top edge, which is not a date. */
  readonly openTop: boolean;
  /** Open toward later: runs to the bottom edge, which is not a date. */
  readonly openBottom: boolean;
  /** Where every possible duration agrees, drawn solid; `null` when none or not a duration. */
  readonly core: Range | null;
  /** Where the event might or might not be, drawn hatched; empty for a bead or a solid span. */
  readonly hatches: readonly Range[];
}

export interface ThreadLayout extends Band {
  readonly mark: Mark;
  readonly path: string;
  readonly words: Words;
}

export interface LaneLayout {
  readonly entityId: string;
  readonly index: number;
  /** 1 to 7: which pigment, by the lane's place in the selection. */
  readonly pigment: number;
  /** The thread's x when it is not drawn to anyone, in lane units. */
  readonly home: number;
  readonly keys: readonly Key[];
  /** `null` when the release has no date for the life, so no thread is drawn. */
  readonly thread: ThreadLayout | null;
}

export interface PlacedMark extends Band {
  readonly eventId: string;
  readonly title: string;
  readonly mark: Mark;
  readonly words: Words;
  readonly laneIndex: number;
  /** In lane units: where the thread of the lane is at this event. */
  readonly x: number;
  /** The lanes that take part in the event, in lane order (more than one: a shared moment). */
  readonly sharedWith: readonly number[];
  readonly roleLabel: string;
  readonly headline: string | null;
  /** What each of the lives in the event did there, in lane order. */
  readonly parts: readonly Part[];
}

/** The gilt stitch of a shared event: one, across every participating thread. */
export interface Stitch extends Range {
  readonly eventId: string;
  readonly x0: number;
  readonly x1: number;
  /** `known-day` is a line across the beads; any other shape stretches over the whole window. */
  readonly shape: Mark['shape'];
}

/** What one life did in an event: its role and the headline of its part, either may be missing. */
export interface Part {
  readonly laneIndex: number;
  readonly role: string;
  readonly headline: string | null;
}

export interface PlacedLabel {
  readonly eventId: string;
  readonly laneIndex: number;
  /** The label starts right of this x (lane units) and at this y (pixels). */
  readonly x: number;
  readonly y: number;
  /** Each life's part, in lane order; empty until the view is zoomed in far enough. */
  readonly roles: readonly Part[];
}

export interface Wash extends Band {
  readonly eventId: string;
  readonly title: string;
  readonly mark: Mark;
  readonly words: Words;
  /** How many earlier washes it lies inside, so the names do not overlap. */
  readonly depth: number;
}

/** A tick of one calendar: CE ticks and Hijri ticks have their own places and their own words. */
export interface PlacedTick {
  readonly y: number;
  readonly value: string;
  readonly label: string;
  readonly calendar: 'ce' | 'ah';
}

export interface WeaveLayout {
  /** Merged mode draws one stream, each event once; lanes mode one thread for each life. */
  readonly merged: boolean;
  readonly zoom: number;
  /** Pixels. */
  readonly height: number;
  /** Lane units. */
  readonly width: number;
  readonly lanes: readonly LaneLayout[];
  readonly marks: readonly PlacedMark[];
  readonly stitches: readonly Stitch[];
  readonly labels: readonly PlacedLabel[];
  readonly washes: readonly Wash[];
  readonly ticks: readonly PlacedTick[];
  readonly scale: TimeScale;
}

const NO_NOTE: DateNote = { precision: null, approximate: [], pending: [] };

/** Every finite coordinate any event is drawn at: what the one scale has to fit. */
function finiteValues(events: readonly EventSummary[]): string[] {
  return events.flatMap(({ timing }) =>
    [timing.start.lower, timing.start.upper, timing.end.lower, timing.end.upper].filter(
      (value) => value !== null,
    ),
  );
}

function windowBand(scale: TimeScale, window: NumrangeBounds, minHeight: number): Band {
  const openTop = window.lower === null;
  const openBottom = window.upper === null;
  let y0 = window.lower === null ? 0 : scale.toPx(window.lower);
  let y1 = window.upper === null ? scale.height : scale.toPx(window.upper);
  if (!openTop && !openBottom && y1 - y0 < minHeight) {
    // Never narrower than the window: it grows evenly, so no side is claimed.
    const middle = (y0 + y1) / 2;
    y0 = middle - minHeight / 2;
    y1 = middle + minHeight / 2;
  }
  return { y0, y1, openTop, openBottom, core: null, hatches: [] };
}

/** A duration: its possible extent, solid where every possibility agrees and hatched elsewhere. */
function durationBand(
  scale: TimeScale,
  event: EventSummary,
  mark: Mark,
  ongoing: boolean,
  minHeight: number,
): Band {
  const occupancy = occupancyOf(event.timing, ongoing);
  const band = windowBand(
    scale,
    { ...extentOf(event.timing), lower: occupancy.from, upper: occupancy.to },
    minHeight,
  );
  if (mark.shape === 'span') {
    return { ...band, core: { y0: band.y0, y1: band.y1 } };
  }
  if (occupancy.core === null) {
    return { ...band, hatches: [{ y0: band.y0, y1: band.y1 }] };
  }
  const core = {
    y0: scale.toPx(occupancy.core.from),
    y1: occupancy.core.to === null ? scale.height : scale.toPx(occupancy.core.to),
  };
  return {
    ...band,
    core,
    hatches: [
      ...(core.y0 > band.y0 ? [{ y0: band.y0, y1: core.y0 }] : []),
      ...(band.y1 > core.y1 ? [{ y0: core.y1, y1: band.y1 }] : []),
    ],
  };
}

function bandOf(
  scale: TimeScale,
  event: EventSummary,
  mark: Mark,
  ongoing: boolean,
  minHeight: number,
): Band {
  return event.kind === 'duration'
    ? durationBand(scale, event, mark, ongoing, minHeight)
    : windowBand(scale, extentOf(event.timing), minHeight);
}

const labelHeight = (label: Pick<PlacedLabel, 'roles'>): number =>
  label.roles.length > 0 ? ROLE_LABEL_HEIGHT : LABEL_HEIGHT;

/**
 * Gives each label a row in the column of its life. Shared events and events with a word badge
 * ask first, then the rest in time order. A label that would sit too far from its bead is left
 * out for want of room: the event is still there, and its words are in the page for a reader.
 */
function placeLabels(
  wanted: readonly (PlacedLabel & { readonly priority: boolean })[],
): PlacedLabel[] {
  const taken = new Map<number, Range[]>();
  const placed: PlacedLabel[] = [];
  const asking = [...wanted].sort((a, b) => Number(b.priority) - Number(a.priority) || a.y - b.y);
  for (const { priority: _priority, ...label } of asking) {
    const rows = taken.get(label.laneIndex) ?? [];
    const height = labelHeight(label);
    let y = label.y;
    for (
      let clash = rows.find((row) => y < row.y1 && y + height > row.y0);
      clash !== undefined;
      clash = rows.find((row) => y < row.y1 && y + height > row.y0)
    ) {
      y = clash.y1;
    }
    if (y - label.y <= MAX_LABEL_PUSH) {
      taken.set(label.laneIndex, [...rows, { y0: y, y1: y + height }]);
      placed.push({ ...label, y });
    }
  }
  return placed.sort((a, b) => a.y - b.y || (a.eventId < b.eventId ? -1 : 1));
}

/**
 * The ticks of both calendars, each as fine as its calendar can be at this zoom with the ticks
 * still `MIN_TICK_SPACING` pixels apart: decades when zoomed out, months when zoomed in (W4b).
 * A Hijri tick is on the first day of an arithmetic month and claims no date.
 */
export function placeTicks(scale: TimeScale): PlacedTick[] {
  const most = Math.floor((scale.toPx(scale.last) - scale.toPx(scale.first)) / MIN_TICK_SPACING);
  const tick =
    (calendar: PlacedTick['calendar']) =>
    ({ value, label }: { value: string; label: string }): PlacedTick => ({
      y: scale.toPx(value),
      value,
      label,
      calendar,
    });
  return [
    ...axisTicks(scale.first, scale.last, most).map(tick('ce')),
    ...hijriTicks(scale.first, scale.last, most).map(tick('ah')),
  ];
}

/** The zoom level at which the events of a comparison fill about a screen and a half. */
export function defaultZoom(comparison: ComparisonResponse): number {
  const { first, last } = createScale(0, finiteValues(comparison.events));
  return zoomToFit(first, last, FIT_HEIGHT);
}

/**
 * The zoom level a weave first shows: the one the link names, else the one that fits the window
 * it names, else the default. The page and the weave both ask, so the share summary and the
 * canvas agree before the reader has changed anything.
 */
export function initialZoom(
  link: {
    readonly zoom: number | null;
    readonly from: string | null;
    readonly to: string | null;
  },
  comparison: ComparisonResponse,
): number {
  return (
    link.zoom ??
    (link.from !== null && link.to !== null
      ? zoomToFit(link.from, link.to, WINDOW_HEIGHT)
      : defaultZoom(comparison))
  );
}

export interface LayoutOptions {
  /** The zoom level; the weave is fitted to a screen and a half when it is left out. */
  readonly zoom?: number;
  /** Merged draws one stream with each event once; lanes (the default) one thread for each life. */
  readonly mode?: ComparisonState['mode'];
  /** Draw only the events two or more of the lives share. The scale does not change with it. */
  readonly sharedOnly?: boolean;
}

/**
 * Lays out the whole weave: one thread per life, every event as its mark, the stitches of the
 * shared events, the labels that have room, the period washes, and the ticks. `ongoing` names the
 * lives whose lifespan has no end. The scale comes from the zoom level alone, so the same event
 * is at the same place in time whichever lives are selected or filtered out.
 */
export function layoutWeave(
  comparison: ComparisonResponse,
  ongoing: ReadonlySet<string>,
  options: LayoutOptions = {},
): WeaveLayout {
  const merged = options.mode === 'merged';
  const values = finiteValues(comparison.events);
  const scale = createScale(options.zoom ?? defaultZoom(comparison), values);
  const events = new Map(comparison.events.map((event) => [event.id, event]));
  const noteOf = (eventId: string) => comparison.dateNotes[eventId] ?? NO_NOTE;
  const width = (merged ? 1 : comparison.lanes.length) * LANE_UNITS;
  const lifespans = new Set(comparison.lanes.map((lane) => lane.lifespanEventId));
  const periodIds = new Set(comparison.periods.map((period) => period.eventId));
  const homes = comparison.lanes.map((_, index) => (merged ? 0.5 : index + 0.5) * LANE_UNITS);

  // The lives that take part in each event, in lane order, and what each one did there.
  const laneOf = new Map(comparison.lanes.map((lane, index) => [lane.entityId, index]));
  const participants = new Map<string, number[]>();
  for (const part of comparison.participations) {
    const index = laneOf.get(part.entityId);
    if (index !== undefined && events.has(part.eventId)) {
      const held = participants.get(part.eventId) ?? [];
      participants.set(
        part.eventId,
        held.includes(index) ? held : [...held, index].sort((a, b) => a - b),
      );
    }
  }

  // Each event of the selection as a band, once, wherever it is drawn.
  const drawn = comparison.events.flatMap((event) => {
    const lanes = participants.get(event.id);
    if (lanes === undefined || lifespans.has(event.id) || periodIds.has(event.id)) {
      return [];
    }
    if (options.sharedOnly === true && lanes.length < 2) {
      return [];
    }
    const mark = markOf(event, noteOf(event.id));
    if (mark.shape === 'undated') {
      return [];
    }
    const minHeight = event.kind === 'duration' ? MIN_BAND : MIN_BEAD;
    return [{ event, mark, lanes, band: bandOf(scale, event, mark, false, minHeight) }];
  });

  // Threads drift together at the events they share; one stream has nothing to drift.
  const pulls = comparison.lanes.map((): Pull[] => []);
  for (const { band, lanes } of merged
    ? []
    : drawn.filter(({ lanes: shared }) => shared.length > 1)) {
    const center = lanes.reduce((sum, lane) => sum + (homes[lane] ?? 0), 0) / lanes.length;
    lanes.forEach((lane, order) => {
      const x = center + (order - (lanes.length - 1) / 2) * STITCH_SPACING;
      pulls[lane]?.push({ start: band.y0 - HOLD_MARGIN, end: band.y1 + HOLD_MARGIN, x });
    });
  }
  const keysOf = homes.map((home, index) => driftKeys(home, pulls[index] ?? [], scale.height));

  const lanes = comparison.lanes.map((lane, index): LaneLayout => {
    const lifespan = events.get(lane.lifespanEventId);
    const isOngoing = ongoing.has(lane.entityId);
    const keys = keysOf[index] ?? [];
    const mark = lifespan === undefined ? null : markOf(lifespan, noteOf(lifespan.id), isOngoing);
    return {
      entityId: lane.entityId,
      index,
      pigment: (index % PIGMENTS) + 1,
      home: homes[index] ?? 0,
      keys,
      thread:
        merged || lifespan === undefined || mark === null || mark.shape === 'undated'
          ? null
          : {
              ...durationBand(scale, lifespan, mark, isOngoing, MIN_BAND),
              mark,
              path: pathOf(keys),
              words: wordsOf(lifespan, mark, noteOf(lifespan.id), isOngoing),
            },
    };
  });

  const roleOf = (laneIndex: number, eventId: string) => {
    const entityId = comparison.lanes[laneIndex]?.entityId;
    return comparison.participations.find(
      (part) => part.entityId === entityId && part.eventId === eventId,
    );
  };
  const marks = drawn.flatMap(({ event, mark, lanes: sharedWith, band }) =>
    (merged ? sharedWith.slice(0, 1) : sharedWith).map((laneIndex): PlacedMark => {
      const part = roleOf(laneIndex, event.id);
      return {
        ...band,
        eventId: event.id,
        title: event.title,
        mark,
        words: wordsOf(event, mark, noteOf(event.id), false),
        laneIndex,
        x: xAt(keysOf[laneIndex] ?? [], (band.y0 + band.y1) / 2),
        sharedWith,
        roleLabel: part?.roleLabel ?? '',
        headline: part?.headline ?? null,
        parts: sharedWith.map((lane): Part => {
          const own = roleOf(lane, event.id);
          return { laneIndex: lane, role: own?.roleLabel ?? '', headline: own?.headline ?? null };
        }),
      };
    }),
  );

  const stitches = (merged ? [] : drawn)
    .filter(({ lanes: shared }) => shared.length > 1)
    .map(({ event, mark, band }): Stitch => {
      const xs = marks.filter((placed) => placed.eventId === event.id).map((placed) => placed.x);
      return {
        eventId: event.id,
        x0: Math.min(...xs),
        x1: Math.max(...xs),
        y0: band.y0,
        y1: band.y1,
        shape: mark.shape,
      };
    });

  // One label for each event, beside the last bead of it. Zoomed in, it says what each life did.
  const showRoles = scale.secondsPerPixel <= ROLES_AT_SECONDS_PER_PIXEL;
  const labels = placeLabels(
    drawn.map(({ event, mark, band, lanes: sharedWith }) => {
      const beads = marks.filter((placed) => placed.eventId === event.id);
      const isBead = mark.shape === 'known-day';
      return {
        eventId: event.id,
        laneIndex: merged ? 0 : Math.max(...sharedWith),
        x: Math.max(...beads.map((placed) => placed.x)),
        y: isBead ? (band.y0 + band.y1) / 2 - LABEL_HEIGHT / 2 : band.y0,
        roles: showRoles ? (beads[0]?.parts ?? []).filter((part) => part.role !== '') : [],
        priority: sharedWith.length > 1 || mark.approximate.length > 0 || mark.pending.length > 0,
      };
    }),
  );

  const washes = comparison.periods.flatMap(({ eventId }): Wash[] => {
    const event = events.get(eventId);
    if (event === undefined) {
      return [];
    }
    const mark = markOf(event, noteOf(eventId));
    return mark.shape === 'undated'
      ? []
      : [
          {
            ...durationBand(scale, event, mark, false, 0),
            eventId,
            title: event.title,
            mark,
            words: wordsOf(event, mark, noteOf(eventId), false),
            depth: 0,
          },
        ];
  });
  const ordered = [...washes].sort((a, b) => a.y0 - b.y0 || a.y1 - b.y1);

  return {
    merged,
    zoom: scale.zoom,
    height: scale.height,
    width,
    lanes,
    marks,
    stitches,
    labels,
    washes: ordered.map((wash, index) => ({
      ...wash,
      depth: ordered.slice(0, index).filter((earlier) => earlier.y1 > wash.y0).length,
    })),
    ticks: placeTicks(scale),
    scale,
  };
}
