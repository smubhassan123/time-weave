import { axisTicks, hijriTicks } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { boundKind } from '@/shared/model';
import type {
  ComparisonResponse,
  ComparisonState,
  DateNote,
  DateWording,
  EventSummary,
  NumrangeBounds,
  WeaveBand,
  WeavePassages,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { groupDense } from './aggregate';
import type { Boundary, Group } from './aggregate';
import { bandPlacements } from './bands';
import { assignColumns } from './columns';
import { wordsOf } from './date-words';
import { driftKeys, pathOf, xAt } from './drift';
import type { Key, Pull } from './drift';
import { extentOf, eventsExtent, markOf, occupancyOf } from './marks';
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
/** A label's height, in pixels; the height one event needs to be told apart from its neighbours. */
export const LABEL_HEIGHT = 24;
/** A label that also names each life's part is taller. */
const ROLE_LABEL_HEIGHT = 44;
/** A label may sit this far below its bead before it is left out for want of room. */
const MAX_LABEL_PUSH = 40;
/**
 * Labels are not measured in the page: their bounds are estimated from their text, for the
 * narrowest lane (the phone's 88 pixels), which is the one that leaves the least room. A label is
 * 13 pixel serif on one line (7 pixels to a letter is a little over), with 12 pixels of padding,
 * 14 pixels from its bead, and at most a lane less 18 pixels wide. A line naming each life's part
 * is as wide as a label can be. A word badge is its text and 18 pixels of padding.
 */
const NARROW_LANE_PX = 88;
const LABEL_CHAR_PX = 7;
const LABEL_PADDING_PX = 12;
const BADGE_PADDING_PX = 18;
const LABEL_OFFSET_PX = 14;
const LABEL_MAX_PX = NARROW_LANE_PX - 18;
/** The link of a mark reaches this far past it (the CSS `inset: -6px -8px` of a bead 12 pixels wide). */
const HIT_HALF_WIDTH_PX = 14;
const HIT_MARGIN_PX = 6;
/**
 * Ticks are about this many pixels apart at the least (a month is up to a tenth shorter than the
 * average one): the zoom level picks how fine they are (W4b).
 */
const MIN_TICK_SPACING = 20;
/** A group says "N events could fall in this period" in three short lines, so a bucket is this tall. */
const GROUP_HEIGHT = 40;
/**
 * A window drawn taller than this is a bracket beside the thread, not a pill on it: about a third
 * of a laptop-high view. It is a fixed height, not a share of the view, so the layout depends on
 * the zoom alone and never on how far the reader has scrolled.
 */
export const BRACKET_MIN_PX = 260;
/** Brackets stand beside the thread, in up to this many columns, each `BRACKET_STEP_PX` further out. */
const BRACKET_COLUMNS = 3;
const BRACKET_GAP_PX = 12;
const BRACKET_STEP_PX = 10;
/**
 * The name of a period runs down the edge of its wash. Its length is estimated from its text, as
 * labels are: 9.5 pixel capitals with their letter spacing, up to 8 pixels to a letter. Names are
 * staggered in up to this many columns, and one that fits in none is left out at this zoom.
 */
const WASH_NAME_COLUMNS = 3;
const WASH_NAME_CHAR_PX = 8;
const WASH_NAME_TOP_PX = 6;
const WASH_NAME_GAP_PX = 6;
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
  readonly words: DateWords;
}

export interface LaneLayout {
  readonly entityId: string;
  readonly index: number;
  /** 1 to 7: which pigment, by the lane's place in the selection. */
  readonly pigment: number;
  /** The thread's x when it is not drawn to anyone, in lane units. */
  readonly home: number;
  readonly keys: readonly Key[];
  /** `null` when neither the life nor any of its events has a date, so no thread is drawn. */
  readonly thread: ThreadLayout | null;
  /** The thread runs from the life's events, frayed at both ends: its birth and death are not known. */
  readonly fromEvents: boolean;
}

export interface PlacedMark extends Band {
  readonly eventId: string;
  readonly title: string;
  readonly mark: Mark;
  readonly words: DateWords;
  readonly laneIndex: number;
  /** In lane units: where the thread of the lane is at this event. */
  readonly x: number;
  /** The lanes that take part in the event, in lane order (more than one: a shared moment). */
  readonly sharedWith: readonly number[];
  /** The window is wider than `BRACKET_MIN_PX`: it is drawn as a faint bracket beside the thread. */
  readonly wide: boolean;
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
  readonly title: string;
  readonly approximate: readonly DateWording[];
  /** The width the label is expected to take, in pixels (see `NARROW_LANE_PX`). */
  readonly width: number;
}

export interface Wash extends Band {
  readonly eventId: string;
  readonly title: string;
  readonly mark: Mark;
  readonly words: DateWords;
  /** Where its name is drawn, or `null` when no column has room for it at this zoom. */
  readonly name: WashName | null;
}

/** The name of a period: the column it stands in, and the stretch it runs over, in pixels. */
export interface WashName {
  readonly column: number;
  readonly y0: number;
  readonly y1: number;
}

/** A tick of one calendar: CE ticks and Hijri ticks have their own places and their own words. */
export interface PlacedTick {
  readonly y: number;
  readonly value: string;
  readonly label: string;
  readonly calendar: 'ce' | 'ah';
}

/**
 * A passage at one event it was revealed or said during, in the column of its band (M56). It is
 * placed as the event's own mark is: the event's window and the same marks of uncertainty.
 */
export interface BandMark extends Band {
  /** `{passage}:{event}`: a passage at two events has two marks. */
  readonly key: string;
  readonly passageId: string;
  readonly eventId: string;
  /** "33:9-10": what the mark says, and the link to the passage's page opens from it. */
  readonly reference: string;
  readonly eventTitle: string;
  readonly mark: Mark;
  readonly words: DateWords;
  /** In lane units: the centre of the band's column. */
  readonly x: number;
}

/** The passages placed in one era, a faint span across the era's window (not a point). */
export interface BandSpan extends Band {
  readonly eventId: string;
  readonly name: string;
  readonly words: DateWords;
  readonly passages: readonly { readonly id: string; readonly reference: string }[];
  readonly x: number;
}

/** One band of passages: a column beside the lives, with its marks, era spans, and crowded periods. */
export interface BandLayout {
  readonly band: WeaveBand;
  readonly x: number;
  /** Every mark of the band that is not gathered into a group. */
  readonly marks: readonly BandMark[];
  readonly spans: readonly BandSpan[];
  /** The crowded calendar buckets drawn as one mark each; the same rules as the lives' (M47). */
  readonly groups: readonly Group[];
  readonly labels: readonly PlacedLabel[];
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
  /** Labels left out for want of room. Their events are still drawn. */
  readonly hiddenLabels: number;
  /** The crowded calendar buckets drawn as one mark each, instead of their events. */
  readonly groups: readonly Group[];
  /** How many events are left out of the drawing because they are in a group. */
  readonly groupedEvents: number;
  readonly washes: readonly Wash[];
  /** The bands of passages that are on, in the order of `WEAVE_BANDS`, after the lives. */
  readonly bands: readonly BandLayout[];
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

/**
 * An event's mark and the band it is drawn as, or `null` when it has no calendar bound at all.
 * The one reading of an event's timing, for a lane and for a band of passages alike.
 */
function placeEvent(
  scale: TimeScale,
  event: EventSummary,
  note: DateNote,
): { readonly mark: Mark; readonly band: Band } | null {
  const mark = markOf(event, note);
  return mark.shape === 'undated'
    ? null
    : {
        mark,
        band: bandOf(scale, event, mark, false, event.kind === 'duration' ? MIN_BAND : MIN_BEAD),
      };
}

/** Whether a window is drawn tall enough to be a bracket beside the thread rather than a mark on it. */
export const isWide = (band: Range): boolean => band.y1 - band.y0 > BRACKET_MIN_PX;

/**
 * The life of an entity whose birth and death are not known, as the events it took part in date
 * it: it begins at the earliest any of them could be and ends at the latest. Both ends are only
 * known as far as that, so both fray. `null` when the events do not bound both sides.
 */
function lifeFromEvents(id: string, events: readonly EventSummary[]): EventSummary | null {
  const bounds = eventsExtent(events);
  if (bounds === null) {
    return null;
  }
  const open = { lower: null, lowerInclusive: false, upper: null, upperInclusive: false };
  return {
    id,
    title: '',
    kind: 'duration',
    displayClass: 'lifespan',
    timing: {
      start: { ...open, lower: bounds.lower, lowerInclusive: bounds.lowerInclusive },
      end: { ...open, upper: bounds.upper, upperInclusive: bounds.upperInclusive },
      status: boundKind(bounds),
      basis: 'source',
      explanationId: null,
    },
  };
}

const labelHeight = (label: Pick<PlacedLabel, 'roles'>): number =>
  label.roles.length > 0 ? ROLE_LABEL_HEIGHT : LABEL_HEIGHT;

/** Pixels as lane units, for the narrowest lane. */
const unitsOf = (pixels: number) => (pixels * LANE_UNITS) / NARROW_LANE_PX;

/** A rectangle of the canvas: lane units across, pixels down. */
export interface Box {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** The estimated size of a label from its words: its title, its badges, and a line of parts. */
function labelWidth(
  title: string,
  approximate: readonly DateWording[],
  roles: readonly Part[],
): number {
  if (roles.length > 0) {
    return LABEL_MAX_PX;
  }
  const badges = approximate.reduce(
    (sum, { text }) =>
      sum + BADGE_PADDING_PX + (text ?? strings.weave.badge.approximate).length * LABEL_CHAR_PX,
    0,
  );
  return Math.min(LABEL_MAX_PX, LABEL_PADDING_PX + title.length * LABEL_CHAR_PX + badges);
}

/** Where a label is on the canvas, and so what it covers. */
export const labelBox = (label: PlacedLabel): Box => {
  const x0 = label.x + unitsOf(LABEL_OFFSET_PX);
  return { x0, x1: x0 + unitsOf(label.width), y0: label.y, y1: label.y + labelHeight(label) };
};

/** What a mark's link covers: a label never sits on it, for it is where a finger or a click lands. */
export const hitBox = (mark: Pick<PlacedMark, 'x' | 'y0' | 'y1'>): Box => ({
  x0: mark.x - unitsOf(HIT_HALF_WIDTH_PX),
  x1: mark.x + unitsOf(HIT_HALF_WIDTH_PX),
  y0: mark.y0 - HIT_MARGIN_PX,
  y1: mark.y1 + HIT_MARGIN_PX,
});

const overlap = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Gives each label a place below its bead where it covers no other label and no mark's link
 * (the marks of its own event aside, which it sits beside). Shared events and events with a word
 * badge ask first, then the rest in time order, and a tie is broken by the id of the event, so
 * the places do not depend on the order the events came in. A label that would sit too far from
 * its bead is left out for want of room: the event is still there, and its words are in the page
 * for a reader.
 */
function placeLabels(
  wanted: readonly (PlacedLabel & { readonly priority: boolean })[],
  marks: readonly Pick<PlacedMark, 'eventId' | 'x' | 'y0' | 'y1'>[],
): PlacedLabel[] {
  const taken: { readonly eventId: string | null; readonly box: Box }[] = marks.map((mark) => ({
    eventId: mark.eventId,
    box: hitBox(mark),
  }));
  const placed: PlacedLabel[] = [];
  const asking = [...wanted].sort(
    (a, b) =>
      Number(b.priority) - Number(a.priority) ||
      a.y - b.y ||
      (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0),
  );
  for (const { priority: _priority, ...label } of asking) {
    let at = label;
    for (
      let clash = taken.find(
        ({ eventId, box }) => eventId !== at.eventId && overlap(labelBox(at), box),
      );
      clash !== undefined && at.y - label.y <= MAX_LABEL_PUSH;
      clash = taken.find(({ eventId, box }) => eventId !== at.eventId && overlap(labelBox(at), box))
    ) {
      at = { ...at, y: clash.box.y1 };
    }
    if (at.y - label.y <= MAX_LABEL_PUSH) {
      taken.push({ eventId: null, box: labelBox(at) });
      placed.push(at);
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
  /** Events that are never left out of the drawing for being in a crowded bucket (the reader's). */
  readonly keep?: ReadonlySet<string>;
  /** The bands of passages that are on, and the passages of the release to place in them. */
  readonly bands?: {
    readonly shown: readonly WeaveBand[];
    readonly passages: WeavePassages;
  };
}

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byId = (a: { readonly id: string }, b: { readonly id: string }) => compareText(a.id, b.id);

type WantedLabel = PlacedLabel & { readonly priority: boolean };

/**
 * One band of passages (M56) in the column at `x`: a mark for each passage at each event it was
 * revealed or said during, placed as that event is (no midpoint, no bound the release lacks), and
 * one faint span across the era of the passages placed in an era. Crowded buckets are gathered
 * with the rules of the lives (`groupDense`), and the labels of the marks left are wanted.
 */
function layoutBand(
  scale: TimeScale,
  buckets: readonly Boundary[],
  passages: WeavePassages,
  band: WeaveBand,
  x: number,
): { readonly layout: Omit<BandLayout, 'labels'>; readonly wanted: readonly WantedLabel[] } {
  const events = new Map(passages.events.map((event) => [event.id, event]));
  const noteOf = (eventId: string) => passages.dateNotes[eventId] ?? NO_NOTE;
  const { points, eras } = bandPlacements(passages, band);

  const everyMark = points.flatMap(({ key, passage, eventId }) => {
    const event = events.get(eventId);
    const placed = event === undefined ? null : placeEvent(scale, event, noteOf(eventId));
    return event === undefined || placed === null
      ? []
      : [
          {
            extent: extentOf(event.timing),
            mark: {
              ...placed.band,
              key,
              passageId: passage.id,
              eventId,
              reference: passage.referenceText,
              eventTitle: event.title,
              mark: placed.mark,
              words: wordsOf(event, placed.mark, noteOf(eventId), false),
              x,
            } satisfies BandMark,
          },
        ];
  });
  const spans = eras.flatMap(({ eventId, name, passages: held }): BandSpan[] => {
    const event = events.get(eventId);
    const mark = event === undefined ? null : markOf(event, noteOf(eventId));
    return event === undefined || mark === null || mark.shape === 'undated'
      ? []
      : [
          {
            ...durationBand(scale, event, mark, false, 0),
            eventId,
            name,
            words: wordsOf(event, mark, noteOf(eventId), false),
            passages: held.map(({ id, referenceText }) => ({ id, reference: referenceText })),
            x,
          },
        ];
  });

  const { groups, grouped } = groupDense(
    everyMark.flatMap(({ extent: { lower, upper }, mark }) =>
      lower === null || upper === null
        ? []
        : [
            {
              eventId: mark.key,
              lane: 0,
              y0: scale.toPx(lower),
              y1: scale.toPx(upper),
              kept: false,
            },
          ],
    ),
    buckets,
    scale.zoom,
    LABEL_HEIGHT,
  );
  const marks = everyMark.map(({ mark }) => mark).filter(({ key }) => !grouped.has(key));
  return {
    layout: { band, x, marks, spans, groups },
    wanted: marks.map(({ key, reference, mark, y0, y1 }) => ({
      eventId: key,
      laneIndex: 0,
      x,
      y: mark.shape === 'known-day' ? (y0 + y1) / 2 - LABEL_HEIGHT / 2 : y0,
      roles: [],
      title: reference,
      approximate: mark.approximate,
      width: labelWidth(reference, mark.approximate, []),
      priority: false,
    })),
  };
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
  // The bands that are on put their events on the one scale too, though no selected life has them.
  const shownBands = options.bands?.shown ?? [];
  const bandEvents = (() => {
    const passages = options.bands?.passages;
    const wanted = new Set(
      passages === undefined
        ? []
        : shownBands.flatMap((band) => {
            const { points, eras } = bandPlacements(passages, band);
            return [...points.map((point) => point.eventId), ...eras.map((era) => era.eventId)];
          }),
    );
    return (passages?.events ?? []).filter((event) => wanted.has(event.id));
  })();
  const values = finiteValues([...comparison.events, ...bandEvents]);
  const scale = createScale(options.zoom ?? defaultZoom(comparison), values);
  // The layout is of what the response says, not of the order it says it in.
  const sortedEvents = [...comparison.events].sort(byId);
  const participations = [...comparison.participations].sort(
    (a, b) =>
      compareText(a.entityId, b.entityId) ||
      compareText(a.eventId, b.eventId) ||
      compareText(a.role, b.role) ||
      compareText(a.roleLabel, b.roleLabel) ||
      compareText(a.headline ?? '', b.headline ?? ''),
  );
  const events = new Map(sortedEvents.map((event) => [event.id, event]));
  const noteOf = (eventId: string) => comparison.dateNotes[eventId] ?? NO_NOTE;
  const columns = merged ? 1 : comparison.lanes.length;
  const lifespans = new Set(comparison.lanes.map((lane) => lane.lifespanEventId));
  const periodIds = new Set(comparison.periods.map((period) => period.eventId));
  const homes = comparison.lanes.map((_, index) => (merged ? 0.5 : index + 0.5) * LANE_UNITS);

  // The lives that take part in each event, in lane order, and what each one did there.
  const laneOf = new Map(comparison.lanes.map((lane, index) => [lane.entityId, index]));
  const participants = new Map<string, number[]>();
  for (const part of participations) {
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
  const ticks = placeTicks(scale);
  // The buckets are the periods between the ticks of the Gregorian calendar, which are as fine as
  // they can be while a bucket still has room for the words of its group.
  const buckets = axisTicks(
    scale.first,
    scale.last,
    Math.floor((scale.toPx(scale.last) - scale.toPx(scale.first)) / GROUP_HEIGHT),
  ).map(({ value, label }) => ({ y: scale.toPx(value), value, label }));
  const everyEvent = sortedEvents.flatMap((event) => {
    const lanes = participants.get(event.id);
    if (lanes === undefined || lifespans.has(event.id) || periodIds.has(event.id)) {
      return [];
    }
    if (options.sharedOnly === true && lanes.length < 2) {
      return [];
    }
    const placed = placeEvent(scale, event, noteOf(event.id));
    return placed === null ? [] : [{ event, lanes, ...placed, wide: isWide(placed.band) }];
  });

  // Crowded calendar buckets become one mark each. Only an event of one life (or any, in one
  // stream) is gathered: the stitch of a shared event stays, as the point of the weave. A wide
  // event is a bracket and adds no clutter, so it is never gathered.
  const { groups, grouped } = groupDense(
    everyEvent.flatMap(({ event, lanes, wide }) => {
      const { lower, upper } = extentOf(event.timing);
      return wide || lower === null || upper === null || (!merged && lanes.length > 1)
        ? []
        : [
            {
              eventId: event.id,
              lane: merged ? 0 : (lanes[0] ?? 0),
              y0: scale.toPx(lower),
              y1: scale.toPx(upper),
              kept: options.keep?.has(event.id) === true,
            },
          ];
    }),
    buckets,
    scale.zoom,
    LABEL_HEIGHT,
  );
  const drawn = everyEvent.filter(({ event }) => !grouped.has(event.id));

  // Threads drift together at the events they share; one stream has nothing to drift.
  const pulls = comparison.lanes.map((): Pull[] => []);
  for (const { band, lanes } of merged
    ? []
    : drawn.filter(({ lanes: shared, wide }) => shared.length > 1 && !wide)) {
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
    const dated =
      lifespan !== undefined && mark !== null && mark.shape !== 'undated'
        ? { life: lifespan, mark }
        : null;
    // A life with no birth or death is a thread from its own events, frayed at both ends.
    const ownEvents = participations.flatMap((part) => {
      const own = events.get(part.eventId);
      return part.entityId === lane.entityId &&
        own !== undefined &&
        !lifespans.has(own.id) &&
        !periodIds.has(own.id)
        ? [own]
        : [];
    });
    const derived =
      merged || dated !== null ? null : lifeFromEvents(lane.lifespanEventId, ownEvents);
    const shown = dated ?? (derived === null ? null : { life: derived, mark: markOf(derived) });
    return {
      entityId: lane.entityId,
      index,
      pigment: (index % PIGMENTS) + 1,
      home: homes[index] ?? 0,
      keys,
      fromEvents: derived !== null,
      thread:
        merged || shown === null
          ? null
          : {
              ...durationBand(scale, shown.life, shown.mark, isOngoing, MIN_BAND),
              mark: shown.mark,
              path: pathOf(keys),
              words: wordsOf(shown.life, shown.mark, noteOf(shown.life.id), isOngoing),
            },
    };
  });

  const roleOf = (laneIndex: number, eventId: string) => {
    const entityId = comparison.lanes[laneIndex]?.entityId;
    return participations.find((part) => part.entityId === entityId && part.eventId === eventId);
  };
  // Wide windows stand beside the thread as brackets, staggered in columns by lane so that two
  // that overlap in time do not draw over each other; one past the last column shares it.
  const bracketColumns = new Map<string, number>();
  const bracketKey = (laneIndex: number, eventId: string) =>
    `${String(merged ? 0 : laneIndex)}:${eventId}`;
  for (const lane of merged ? [0] : comparison.lanes.map((_, index) => index)) {
    const brackets = drawn
      .filter(({ wide, lanes: shared }) => wide && (merged || shared.includes(lane)))
      .sort((a, b) => a.band.y0 - b.band.y0 || compareText(a.event.id, b.event.id));
    assignColumns(
      brackets.map(({ band }) => ({ start: band.y0, end: band.y1 })),
      BRACKET_COLUMNS,
    ).forEach((column, order) => {
      bracketColumns.set(
        bracketKey(lane, brackets[order]?.event.id ?? ''),
        column ?? BRACKET_COLUMNS - 1,
      );
    });
  }
  const marks = drawn.flatMap(({ event, mark, lanes: sharedWith, band, wide }) =>
    (merged ? sharedWith.slice(0, 1) : sharedWith).map((laneIndex): PlacedMark => {
      const part = roleOf(laneIndex, event.id);
      const column = bracketColumns.get(bracketKey(laneIndex, event.id)) ?? 0;
      const beside = wide ? unitsOf(BRACKET_GAP_PX + column * BRACKET_STEP_PX) : 0;
      return {
        ...band,
        eventId: event.id,
        title: event.title,
        mark,
        words: wordsOf(event, mark, noteOf(event.id), false),
        laneIndex,
        x: xAt(keysOf[laneIndex] ?? [], (band.y0 + band.y1) / 2) + beside,
        sharedWith,
        wide,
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
    .filter(({ lanes: shared, wide }) => shared.length > 1 && !wide)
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
  const wantedLabels = drawn.map(({ event, mark, band, lanes: sharedWith }): WantedLabel => {
    const beads = marks.filter((placed) => placed.eventId === event.id);
    const isBead = mark.shape === 'known-day';
    const roles = showRoles ? (beads[0]?.parts ?? []).filter((part) => part.role !== '') : [];
    return {
      eventId: event.id,
      laneIndex: merged ? 0 : Math.max(...sharedWith),
      x: Math.max(...beads.map((placed) => placed.x)),
      y: isBead ? (band.y0 + band.y1) / 2 - LABEL_HEIGHT / 2 : band.y0,
      roles,
      title: event.title,
      approximate: mark.approximate,
      width: labelWidth(event.title, mark.approximate, roles),
      priority: sharedWith.length > 1 || mark.approximate.length > 0 || mark.pending.length > 0,
    };
  });

  // The bands of passages stand in columns after the lives, and their labels are packed with the
  // lives' so that no label sits on a mark of either.
  const bandColumns = (options.bands === undefined ? [] : shownBands).map((band, index) =>
    layoutBand(
      scale,
      buckets,
      options.bands?.passages ?? { taggedEventIds: [], passages: [], events: [], dateNotes: {} },
      band,
      (columns + index + 0.5) * LANE_UNITS,
    ),
  );
  const bandMarks = bandColumns.flatMap(({ layout }) => layout.marks);
  const placedLabels = placeLabels(
    [...wantedLabels, ...bandColumns.flatMap(({ wanted }) => wanted)],
    // A bracket is faint and tall: its link is not somewhere a label may never sit.
    [
      ...marks.filter(({ wide }) => !wide),
      ...bandMarks.map(({ key, x, y0, y1 }) => ({ eventId: key, x, y0, y1 })),
    ],
  );
  const bandKeys = new Set(bandMarks.map(({ key }) => key));
  const labels = placedLabels.filter((label) => !bandKeys.has(label.eventId));
  const bands = bandColumns.map(({ layout }): BandLayout => ({
    ...layout,
    labels: placedLabels.filter((label) => layout.marks.some(({ key }) => key === label.eventId)),
  }));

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
            name: null,
          },
        ];
  });
  const ordered = [...washes].sort(
    (a, b) => a.y0 - b.y0 || a.y1 - b.y1 || compareText(a.eventId, b.eventId),
  );
  // Names run down the edge from the top of their wash; where two would overlap, the later one
  // stands one column further in, and one that fits in no column is left out.
  const nameStretches = ordered.map(({ y0, title }) => ({
    y0: y0 + WASH_NAME_TOP_PX,
    y1: y0 + WASH_NAME_TOP_PX + title.length * WASH_NAME_CHAR_PX + WASH_NAME_GAP_PX,
  }));
  const nameColumns = assignColumns(
    nameStretches.map(({ y0, y1 }) => ({ start: y0, end: y1 })),
    WASH_NAME_COLUMNS,
  );

  return {
    merged,
    zoom: scale.zoom,
    height: scale.height,
    width: (columns + bands.length) * LANE_UNITS,
    lanes,
    marks,
    stitches,
    labels,
    hiddenLabels: wantedLabels.length + bandMarks.length - placedLabels.length,
    groups,
    groupedEvents: grouped.size,
    washes: ordered.map((wash, index) => {
      const column = nameColumns[index] ?? null;
      const stretch = nameStretches[index];
      return {
        ...wash,
        name: column === null || stretch === undefined ? null : { column, ...stretch },
      };
    }),
    bands,
    ticks,
    scale,
  };
}
