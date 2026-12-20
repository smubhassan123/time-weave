import { labelEventYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { extentWithin, extentsOverlap } from '@/shared/model';
import type { ComparisonResponse, NumrangeBounds } from '@/shared/model';
import { addRational, negateRational, parseRational } from '@/shared/timing';

import { layoutWeave } from '../weave/layout';
import type { LaneLayout, PlacedMark, Wash } from '../weave/layout';
import { eventsInOrder, periodOf } from '../weave/list-rows';
import { extentOf } from '../weave/marks';

import { orderColumns } from './column-order';

/**
 * The geometry of the weave v2 storyline (M84, design `weave-v2`, "The storyline canvas (1b)"):
 * one row for each drawn event, down the page, and one thread for each life, across it. It is
 * pure: no React and no drawing. The order of the rows, the lives' lifespans, the frayed ends and
 * the period washes all come from the current weave's layout, so the list and the storyline never
 * disagree; what is new is the spacing, the columns, and the knots.
 *
 * The spacing follows the order of the events, not a true scale. Nothing here dates anything: the
 * years between two rows only widen the step (and are labelled in whole years where a gap is long),
 * and every date shown is the event's own years, never a midpoint (hard rule 5).
 */

/** What a row is, in pixels, on the web and on a phone. */
const SIZES = {
  web: { unit: 46, lead: 13, top: 40, periodTop: 104, periodHead: 72, ruleGap: 14, assumed: 21 },
  phone: { unit: 40, lead: 11, top: 40, periodTop: 96, periodHead: 64, ruleGap: 10, assumed: 53 },
};

/**
 * A row's height (its title's lines and its date) before the page has measured it (M100): a phone
 * assumes two lines of title under the date (2 × 14px × 1.25, and 12px × 1.5), so a first layout
 * never overlaps, and the web one line (16px × 1.3), which fits a unit anyway.
 */
export const ASSUMED_ROW_HEIGHT = { web: SIZES.web.assumed, phone: SIZES.phone.assumed };

/** How the columns are drawn: how far apart, how thick the threads, how big a life's own dot. */
interface Columns {
  readonly pitch: number;
  readonly thread: number;
  readonly dot: number;
}

/** The web's columns, whatever the number of lives. */
const WEB_COLUMNS: Columns = { pitch: 36, thread: 3, dot: 4.5 };

/**
 * A phone's columns by the number of lives drawn (M90): the first tier whose `upTo` is at least
 * the number, so a few lives are roomy and many still fit in 375px. A tier is chosen once for the
 * whole weave, so the knots stay one size. The dot shrinks only in the last tier, where two dots
 * in neighbouring columns (the might-fall rows) would touch at 10px; the knots clear their
 * neighbours' threads at every pitch here. On a 375px phone the columns and their margins take
 * 78px for 2 lives, 130px for 5 (as before M90) and 158px for 10, so 10 lives leave the titles
 * about 28px less than 5 did; 20 lives take 240px.
 */
export const PHONE_COLUMNS: readonly (Columns & { readonly upTo: number })[] = [
  { upTo: 3, pitch: 28, thread: 3, dot: 4.5 },
  { upTo: 6, pitch: 20, thread: 2.5, dot: 4.5 },
  { upTo: 10, pitch: 12, thread: 2, dot: 4.5 },
  { upTo: Infinity, pitch: 10, thread: 1.5, dot: 3.5 },
];

const columnsFor = (phone: boolean, lives: number): Columns =>
  phone ? (PHONE_COLUMNS.find((tier) => lives <= tier.upTo) ?? WEB_COLUMNS) : WEB_COLUMNS;
/** A row's step is a unit plus this much of a unit for each year between the events, up to six. */
const STEP_PER_YEAR = 0.3;
const MAX_STEP_YEARS = 6;
/** A gap of this many years or more is labelled "N years" (a shorter one only adds its step). */
const LABELLED_GAP_YEARS = 2;
/**
 * A labelled gap's step is at least this many units, so the label has a line of its own between
 * a two-line phone title with its date and the next row (it would overlap at 2 years' 1.6 units).
 */
const LABELLED_MIN_STEP = 2.2;
/** The least space between two rows' text (M100), and round a gap's label. */
const ROW_GAP = 8;
/** A gap's label is one line of 12px type (12px × 1.5). */
const LABEL_HEIGHT = 18;
/** Room under the last row, and from the last row to the rule above "might fall in this period". */
const BOTTOM = 50;
const MAYBE_HEAD = 40;
/** Under this width the period bands are a strip at the left edge. */
export const NARROW_WIDTH = 760;
/** The mean Gregorian year in seconds (the same as the weave's scale, which does not export it). */
const SECONDS_PER_YEAR = 31_556_952;
/** The shapes of a date that is a window: sometime between two dates, or on one side only. */
const WINDOW_SHAPES: readonly string[] = ['between', 'after', 'before'];

export interface StorylineWeave {
  readonly comparison: ComparisonResponse;
  /** The lives in lane order; one that still goes on has no end to its thread. */
  readonly lives: readonly { readonly id: string; readonly isOngoing: boolean }[];
}

export interface StorylineOptions {
  readonly phone: boolean;
  /** The width of the canvas in pixels: under 760 the period bands are a strip. */
  readonly width: number;
  /** Rows are only the events two or more lives share. */
  readonly sharedOnly: boolean;
  /** A period's event id: rows are what is dated for certain inside it, the rest `maybe`. */
  readonly period?: string;
  /**
   * A range of years (M93), in place of a period: rows are the events whose whole window is inside
   * it (`extentWithin`), the rest that overlap it (`extentsOverlap`) are `maybe`. A side that is
   * `null` is open and holds everything on that side. It never has a period beside it.
   */
  readonly range?: NumrangeBounds;
  readonly openEventId?: string;
  /**
   * How tall each row's text is in pixels (M100), by event id: the layout steps by at least the two
   * rows' half-heights and a gap, so a title of any number of lines has its room. With none, rows
   * are a fixed unit apart; with some, a row that is not in it is as tall as `ASSUMED_ROW_HEIGHT`.
   */
  readonly rowHeights?: ReadonlyMap<string, number>;
  /** The key events (bold titles, filled dots). The release does not mark them, so the page says. */
  readonly keyEventIds?: ReadonlySet<string>;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A life's own event: a dot on its column. */
export interface StorylineDot {
  readonly entityId: string;
  readonly x: number;
}

/** An event of two or more lives: one knot, in the first of their columns, whatever the number. */
export interface StorylineKnot {
  readonly x: number;
  readonly entityIds: readonly string[];
}

export interface StorylineRow {
  readonly eventId: string;
  readonly title: string;
  /** The row's centre, pixels from the top of the canvas. */
  readonly y: number;
  /** The room the row takes, centred on `y`: a unit, or its text's height when that is more. */
  readonly height: number;
  /**
   * The years the event can fall in, in both calendars ("624", "589–591"); an open window reads
   * "After …" or "Before …", and an event with no date at all has none.
   */
  readonly years: DateWords | null;
  /** The years are a stretch of them, so a phone writes "between 589–591". */
  readonly between: boolean;
  /** The name of the period that holds the event (as the list's sections say), or `null` when none does. */
  readonly period: string | null;
  /** The ids of the lives that took part, in lane order. */
  readonly entityIds: readonly string[];
  readonly key: boolean;
  /** The date is a window (between, before or after): its dots are dashed. */
  readonly window: boolean;
  /** One for an event of one life; one for each life of a `maybe` row, which has no knot. */
  readonly dots: readonly StorylineDot[];
  readonly knot: StorylineKnot | null;
}

/** A stretch of two years or more between rows, labelled "N years" halfway between them. */
export interface GapLabel {
  /** The row above it. */
  readonly afterRow: number;
  readonly y: number;
  readonly years: number;
}

export interface StorylineThread {
  readonly firstRow: number;
  readonly lastRow: number;
  /** The thread's points down the column, bending to the column of each knot it takes part in. */
  readonly points: readonly Point[];
  /** The thread goes on past its first row (dashed), because its start is uncertain or not drawn. */
  readonly frayedStart: boolean;
  readonly frayedEnd: boolean;
}

export interface StorylineColumn {
  readonly entityId: string;
  /** 1 to 7: the life's pigment, by its place in the selection. */
  readonly pigment: number;
  readonly x: number;
  /** `null` when the life has no dated lifespan and no events that bound one. */
  readonly thread: StorylineThread | null;
}

export interface PeriodBand {
  readonly eventId: string;
  readonly name: string;
  readonly years: DateWords;
  /** The first and the last row of the band. */
  readonly firstRow: number;
  readonly lastRow: number;
  readonly eventCount: number;
  readonly y0: number;
  readonly y1: number;
  /** A strip at the left edge (a phone, or a window under 760px) instead of a label at the right. */
  readonly narrow: boolean;
}

export interface Storyline {
  /** What a row is, in pixels (46 on the web, 40 on a phone), for the canvas's row buttons and washes. */
  readonly unit: number;
  readonly rows: readonly StorylineRow[];
  /** Period or range mode: the height of the header band at the top, above the first row; otherwise `null`. */
  readonly head: number | null;
  /** Period or range mode: events that only might fall in the period or years, below the rows, with dots only. */
  readonly maybe: readonly StorylineRow[];
  /** Period mode: where the rule above `maybe` is, or `null` when there are none. */
  readonly maybeRule: number | null;
  readonly gaps: readonly GapLabel[];
  /** How thick a thread is drawn, in pixels: the phone's thins as more lives are drawn. */
  readonly threadWidth: number;
  /** The radius of a life's own dot, in pixels: the phone's shrinks only for the most lives. */
  readonly dotRadius: number;
  /** The columns in order, one for each drawn life. */
  readonly columns: readonly StorylineColumn[];
  /** The period bands; none inside a period or a range, whose own header says where it is. */
  readonly bands: readonly PeriodBand[];
  /** The open event's row, so the canvas can draw its wash and rubric line. */
  readonly selected: { readonly index: number; readonly y: number; readonly maybe: boolean } | null;
  readonly height: number;
}

/** The years from one axis value to a later one (a distance, never a date). */
function yearsBetween(from: string, to: string): number {
  const { num, den } = addRational(parseRational(to), negateRational(parseRational(from)));
  return Number(num) / Number(den) / SECONDS_PER_YEAR;
}

/**
 * The events of a period, in time order: those whose every possible moment is inside the part of
 * the period that is certain (as the list's sections say), and, apart, those that only overlap the
 * period's possible extent.
 */
function splitByPeriod(
  ordered: readonly PlacedMark[],
  wash: Wash | undefined,
): { certain: PlacedMark[]; maybe: PlacedMark[] } {
  const core = wash?.core ?? null;
  const inside = (mark: PlacedMark) => core !== null && core.y0 <= mark.y0 && mark.y1 <= core.y1;
  return {
    certain: ordered.filter(inside),
    maybe: ordered.filter(
      (mark) => wash !== undefined && !inside(mark) && mark.y1 > wash.y0 && mark.y0 < wash.y1,
    ),
  };
}

/**
 * The events of a range of years, in time order: those whose whole possible extent is inside the
 * range, and, apart, those that only overlap it.
 */
function splitByRange(
  ordered: readonly PlacedMark[],
  extents: ReadonlyMap<string, NumrangeBounds>,
  range: NumrangeBounds,
): { certain: PlacedMark[]; maybe: PlacedMark[] } {
  const relates = (mark: PlacedMark, test: (a: NumrangeBounds, b: NumrangeBounds) => boolean) => {
    const extent = extents.get(mark.eventId);
    return extent !== undefined && test(extent, range);
  };
  const inside = (mark: PlacedMark) => relates(mark, extentWithin);
  return {
    certain: ordered.filter(inside),
    maybe: ordered.filter((mark) => !inside(mark) && relates(mark, extentsOverlap)),
  };
}

/** Where a column is across the canvas, by the number of its life. */
type ColumnOf = (life: number) => number;

/** The knot of a shared event is in the first of its lives' columns, whatever the number. */
const knotX = (mark: PlacedMark, columnOf: ColumnOf) => Math.min(...mark.sharedWith.map(columnOf));

/**
 * The rows' centres: a unit apart, and a little more for the years between the two events (up to
 * six), with a label for a gap of two years or more, which gets at least the room of four years'
 * step. An open side has no position to measure from, so it adds no years. Rows are also far
 * enough apart for their heights (M100) and a gap, and a labelled gap for its label between them
 * too; its label is halfway between the edges of the two rows. No heights, no such rule.
 */
function placeRows(
  marks: readonly PlacedMark[],
  extents: ReadonlyMap<string, NumrangeBounds>,
  top: number,
  unit: number,
  heights: readonly number[],
): { ys: number[]; gaps: GapLabel[] } {
  const ys: number[] = [];
  const gaps: GapLabel[] = [];
  marks.forEach((mark, row) => {
    const before = marks[row - 1];
    const previous = ys[row - 1];
    if (before === undefined || previous === undefined) {
      ys.push(top);
      return;
    }
    const from = extents.get(before.eventId)?.lower ?? null;
    const to = extents.get(mark.eventId)?.lower ?? null;
    const years = from === null || to === null ? 0 : Math.max(0, yearsBetween(from, to));
    const labelled = years >= LABELLED_GAP_YEARS;
    const step = 1 + STEP_PER_YEAR * Math.min(years, MAX_STEP_YEARS);
    const above = heights[row - 1] ?? 0;
    const below = heights[row] ?? 0;
    const room = (above + below) / 2 + ROW_GAP + (labelled ? LABEL_HEIGHT + ROW_GAP : 0);
    const y =
      previous + Math.max(unit * (labelled ? Math.max(step, LABELLED_MIN_STEP) : step), room);
    ys.push(y);
    if (labelled) {
      gaps.push({
        afterRow: row - 1,
        y: (previous + above / 2 + y - below / 2) / 2,
        years: Math.round(years),
      });
    }
  });
  return { ys, gaps };
}

/**
 * A life's thread: from the first row at or after its start to the last row at or before its end,
 * bending through the knot of each shared event it takes part in. An end that is outside the rows
 * (it is clamped to the first or last), or that the life's dates do not give to the day, frays.
 */
function threadOf(
  life: LaneLayout,
  marks: readonly PlacedMark[],
  ys: readonly number[],
  columnOf: ColumnOf,
  lead: number,
): StorylineThread | null {
  const span = life.thread;
  const firstMark = marks[0];
  const lastMark = marks.at(-1);
  if (span === null || firstMark === undefined || lastMark === undefined) {
    return null;
  }
  const firstRow = marks.findIndex((mark) => mark.y1 >= span.y0);
  const lastRow = marks.findLastIndex((mark) => mark.y0 <= span.y1);
  if (firstRow < 0 || lastRow < firstRow) {
    return null;
  }
  const start = ys[firstRow] ?? 0;
  const end = ys[lastRow] ?? 0;
  const x = columnOf(life.index);
  const knots = marks.flatMap((mark, row) =>
    row >= firstRow &&
    row <= lastRow &&
    mark.sharedWith.length > 1 &&
    mark.sharedWith.includes(life.index)
      ? [{ y: ys[row] ?? 0, knot: knotX(mark, columnOf) }]
      : [],
  );
  // The thread leaves its column `lead` before the knot's row, meets the knot's column at the row,
  // and is back `lead` after, where there is room for it between the ends.
  const points = [
    { x, y: start },
    ...knots.flatMap(({ y, knot }) => [
      ...(y - lead > start ? [{ x, y: y - lead }] : []),
      { x: knot, y },
      ...(y + lead < end ? [{ x, y: y + lead }] : []),
    ]),
    { x, y: end },
  ].filter(
    (point, at, all) => at === 0 || point.x !== all[at - 1]?.x || point.y !== all[at - 1]?.y,
  );
  return {
    firstRow,
    lastRow,
    points,
    frayedStart: span.mark.frayedStart || span.y0 < firstMark.y0,
    frayedEnd: span.mark.frayedEnd || (span.mark.shape !== 'continues' && span.y1 > lastMark.y1),
  };
}

/**
 * The periods that hold rows, each from halfway to the row before its first to halfway to the row
 * after its last (the edge of the row, for the first and the last), so the bands meet and no row
 * is in two. A band then reaches on to the next band's top, over rows no period holds for certain. A period holds the events dated for certain inside it (the list's sections); one
 * with no rows has no band.
 */
function bandsOf(
  marks: readonly PlacedMark[],
  ys: readonly number[],
  washes: readonly Wash[],
  heights: readonly number[],
  narrow: boolean,
): PeriodBand[] {
  const holder = marks.map((mark) => periodOf(mark, washes));
  const edge = (row: number, side: 1 | -1) => {
    const own = ys[row] ?? 0;
    const next = ys[row + side];
    return next === undefined ? own + (side * (heights[row] ?? 0)) / 2 : (own + next) / 2;
  };
  return washes
    .flatMap((wash): PeriodBand[] => {
      const held = holder.flatMap((each, row) => (each === wash ? [row] : []));
      const firstRow = held[0];
      const lastRow = held.at(-1);
      return firstRow === undefined || lastRow === undefined
        ? []
        : [
            {
              eventId: wash.eventId,
              name: wash.title,
              years: wash.words,
              firstRow,
              lastRow,
              eventCount: held.length,
              y0: edge(firstRow, -1),
              y1: edge(lastRow, 1),
              narrow,
            },
          ];
    })
    .sort((a, b) => a.firstRow - b.firstRow)
    .map((band, at, all) => {
      // A band reaches down to the next one, so the rows between them (dated too loosely to be
      // certain in either) read under the earlier period, and its sticky name stays up over them.
      const next = all[at + 1];
      return next === undefined || next.y0 <= band.y1 ? band : { ...band, y1: next.y0 };
    });
}

export function layoutStoryline(weave: StorylineWeave, options: StorylineOptions): Storyline {
  const { comparison } = weave;
  const size = options.phone ? SIZES.phone : SIZES.web;
  const extents = new Map(comparison.events.map((event) => [event.id, extentOf(event.timing)]));

  // The rows are the list's: the canvas's own marks in time order, an event once. Nothing is left
  // out for being crowded, because every title is printed in full.
  const layout = layoutWeave(
    comparison,
    new Set(weave.lives.filter((life) => life.isOngoing).map((life) => life.id)),
    { mode: 'lanes', sharedOnly: options.sharedOnly, keep: new Set(extents.keys()) },
  );
  const ordered = eventsInOrder(layout.marks);
  const windowed = options.period !== undefined || options.range !== undefined;
  const { certain: marks, maybe: mayMarks } =
    options.range !== undefined
      ? splitByRange(ordered, extents, options.range)
      : options.period === undefined
        ? { certain: ordered, maybe: [] }
        : splitByPeriod(
            ordered,
            layout.washes.find((wash) => wash.eventId === options.period),
          );

  // What each row's text takes (none when the page gives none), and what each row takes of the canvas.
  const textHeights = (list: readonly PlacedMark[]) =>
    list.map((mark) =>
      options.rowHeights === undefined ? 0 : (options.rowHeights.get(mark.eventId) ?? size.assumed),
    );
  const heights = textHeights(marks);
  const roomOf = (height: number) => Math.max(size.unit, height);

  const top = windowed ? size.periodTop : size.top;
  const { ys, gaps } = placeRows(marks, extents, top, size.unit, heights);
  const lastY = ys.at(-1) ?? top;
  const bottom = (height: number) => Math.max(BOTTOM, height / 2 + ROW_GAP);
  const rule = lastY + bottom(heights.at(-1) ?? 0) + size.ruleGap;
  // The might-fall rows are stacked: each takes its height and a gap, and at least a unit.
  let stacked = rule + MAYBE_HEAD;
  const mayHeights = textHeights(mayMarks);
  const mayYs = mayHeights.map((height) => {
    const room = Math.max(size.unit, height + ROW_GAP);
    stacked += room;
    return stacked - room / 2;
  });

  // One column for each life with a thread or an event here, in the order with fewest crossings.
  const drawn = layout.lanes.filter(
    (lane) =>
      lane.thread !== null ||
      [...marks, ...mayMarks].some((mark) => mark.sharedWith.includes(lane.index)),
  );
  const order = orderColumns(
    drawn.map((lane) => lane.index),
    marks.map((mark) => mark.sharedWith),
  );
  const { pitch, thread, dot } = columnsFor(options.phone, drawn.length);
  const columnOf: ColumnOf = (life) => order.indexOf(life) * pitch;
  const entityOf = (life: number) => layout.lanes[life]?.entityId ?? '';

  const rowOf = (mark: PlacedMark, y: number, height: number, isMaybe: boolean): StorylineRow => {
    const isWindow = WINDOW_SHAPES.includes(mark.mark.shape);
    const extent = extents.get(mark.eventId);
    const shared = !isMaybe && mark.sharedWith.length > 1;
    const years = extent === undefined ? null : labelEventYears(extent);
    return {
      eventId: mark.eventId,
      title: mark.title,
      y,
      height: roomOf(height),
      years,
      // Only a window of the event's own, and only when its years are more than one ("589–591").
      between: mark.mark.shape === 'between' && years?.ce.includes('–') === true,
      period: periodOf(mark, layout.washes)?.title ?? null,
      entityIds: mark.sharedWith.map(entityOf),
      key: options.keyEventIds?.has(mark.eventId) === true,
      window: isMaybe || isWindow,
      dots: shared
        ? []
        : mark.sharedWith.map((life) => ({ entityId: entityOf(life), x: columnOf(life) })),
      knot: shared ? { x: knotX(mark, columnOf), entityIds: mark.sharedWith.map(entityOf) } : null,
    };
  };
  const rows = marks.map((mark, at) => rowOf(mark, ys[at] ?? top, heights[at] ?? 0, false));
  const maybe = mayMarks.map((mark, at) =>
    rowOf(mark, mayYs[at] ?? rule, mayHeights[at] ?? 0, true),
  );

  const columns = order.flatMap((index): StorylineColumn[] => {
    const lane = layout.lanes[index];
    return lane === undefined
      ? []
      : [
          {
            entityId: lane.entityId,
            pigment: lane.pigment,
            x: columnOf(index),
            thread: threadOf(lane, marks, ys, columnOf, size.lead),
          },
        ];
  });

  const openAt = rows.findIndex((row) => row.eventId === options.openEventId);
  const openMaybe = maybe.findIndex((row) => row.eventId === options.openEventId);
  const selectedRow = rows[openAt] ?? maybe[openMaybe];
  return {
    unit: size.unit,
    rows,
    head: windowed ? size.periodHead : null,
    maybe,
    maybeRule: maybe.length === 0 ? null : rule,
    gaps,
    threadWidth: thread,
    dotRadius: dot,
    columns,
    bands: windowed
      ? []
      : bandsOf(
          marks,
          ys,
          layout.washes,
          rows.map((row) => row.height),
          options.phone || options.width < NARROW_WIDTH,
        ),
    selected:
      selectedRow === undefined
        ? null
        : { index: openAt >= 0 ? openAt : openMaybe, y: selectedRow.y, maybe: openAt < 0 },
    height: (mayYs.at(-1) ?? lastY) + bottom(mayHeights.at(-1) ?? heights.at(-1) ?? 0),
  };
}
