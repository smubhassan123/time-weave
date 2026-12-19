import type { ContentsOrder } from './public-api';
import { readMarkOf } from './reader-cookie';

/**
 * Reading a life event by event (M36): the order its events are read in, where the reader is in
 * it, which chapters its events fall under, and what has been read. Plain functions over lists,
 * so the server page and the browser work out the same answers.
 */

/**
 * One event of a life's reading order, with the chapter the engine entails it lies in, if any,
 * and the period of history it is in (entailed, or its whole window lies inside), if any.
 */
export interface ReadingStep {
  readonly id: string;
  readonly chapterId: string | null;
  readonly periodId: string | null;
}

/**
 * What a life's events are grouped under, one level only: a life with chapters of its own reads
 * as those (`chapter`), any other as the periods of history (`period`).
 */
export type HeadingKind = 'chapter' | 'period';

/** The heading of a kind that an event is under, or `null` when it is under none. */
export const headingOf = (step: ReadingStep, kind: HeadingKind): string | null =>
  kind === 'period' ? step.periodId : step.chapterId;

/**
 * The events in the order they are read: those the order places, then the undated ones, which
 * the time order lists last and the author's telling never has.
 */
export function readingOrder<T>(contents: {
  readonly items: readonly T[];
  readonly unplaced: readonly T[];
}): T[] {
  return [...contents.items, ...contents.unplaced];
}

/** Where one event is in the reading order: the event, its 1-based position, and its neighbours. */
export interface ReadingPlace<T> {
  readonly current: T;
  readonly position: number;
  readonly total: number;
  readonly previous: T | null;
  readonly next: T | null;
}

/** The place of `eventId` in `steps`, or `null` when the life's order does not have it. */
export function readingPlace<T extends { readonly id: string }>(
  steps: readonly T[],
  eventId: string,
): ReadingPlace<T> | null {
  const index = steps.findIndex((step) => step.id === eventId);
  const current = steps[index];
  return current === undefined
    ? null
    : {
        current,
        position: index + 1,
        total: steps.length,
        previous: steps[index - 1] ?? null,
        next: steps[index + 1] ?? null,
      };
}

/**
 * Where reading opens: at `eventId` when the order has it, else at the first event (a saved
 * place from an older release may name an event the life no longer has). `null` for no events.
 */
export function openingPlace<T extends { readonly id: string }>(
  steps: readonly T[],
  eventId: string | undefined,
): ReadingPlace<T> | null {
  const first = steps[0];
  const wanted = eventId === undefined ? null : readingPlace(steps, eventId);
  return wanted ?? (first === undefined ? null : readingPlace(steps, first.id));
}

/** Events under one heading of `HeadingKind` (`null`: none the engine entails, or the release gives). */
export interface HeadingRun<T> {
  readonly headingId: string | null;
  readonly steps: readonly T[];
}

/**
 * The events of a life in time order grouped as the contents shows them: one group for each
 * heading, with its events in reading order, and one group for the events no heading holds. The
 * groups of chapters stand where their first event is read, so the contents start where reading
 * does; the groups of periods stand in the periods' own time order, with the events in none
 * last. A heading never covers an event the engine does not entail is inside it, or the release
 * does not give.
 */
export function groupByChapter<T extends ReadingStep>(
  steps: readonly T[],
  headingIds: readonly string[],
  kind: HeadingKind,
): HeadingRun<T>[] {
  const known = new Set(headingIds);
  const groups = new Map<string | null, T[]>();
  for (const step of steps) {
    const found = headingOf(step, kind);
    const headingId = found !== null && known.has(found) ? found : null;
    groups.set(headingId, [...(groups.get(headingId) ?? []), step]);
  }
  const order = kind === 'period' ? [...headingIds, null] : [...groups.keys()];
  return order.flatMap((headingId) => {
    const grouped = groups.get(headingId);
    return grouped === undefined ? [] : [{ headingId, steps: grouped }];
  });
}

/**
 * The events of the author's telling grouped as it is read: a new group starts whenever the
 * heading changes, so the sequence the author chose is kept and a heading can come back.
 */
export function runsByChapter<T extends ReadingStep>(
  steps: readonly T[],
  kind: HeadingKind,
): HeadingRun<T>[] {
  const runs: { headingId: string | null; steps: T[] }[] = [];
  for (const step of steps) {
    const last = runs[runs.length - 1];
    const headingId = headingOf(step, kind);
    if (last?.headingId !== headingId) {
      runs.push({ headingId, steps: [step] });
    } else {
      last.steps.push(step);
    }
  }
  return runs;
}

/**
 * The events of a life as the contents groups them: the author's telling keeps its own sequence
 * (`runsByChapter`), time order reads as headings (`groupByChapter`). `order` is `undefined` for
 * a list that has no telling, such as a reading path's steps.
 */
export function chapterGroups<T extends ReadingStep>(
  order: ContentsOrder | undefined,
  steps: readonly T[],
  headingIds: readonly string[],
  kind: HeadingKind,
): HeadingRun<T>[] {
  return order === 'telling' ? runsByChapter(steps, kind) : groupByChapter(steps, headingIds, kind);
}

/** What the contents shows beside an event: the one being read, one read before, or not yet. */
export type ReadState = 'current' | 'read' | 'unread';

/** `marks` are the short read marks of the reader cookie (`readMarks`). */
export function readStateOf(
  eventId: string,
  currentId: string,
  marks: ReadonlySet<string>,
): ReadState {
  if (eventId === currentId) {
    return 'current';
  }
  return marks.has(readMarkOf(eventId)) ? 'read' : 'unread';
}

/** How many of the events are read, counting the one being read (opening it marks it). */
export function readCount(
  steps: readonly { readonly id: string }[],
  currentId: string,
  marks: ReadonlySet<string>,
): number {
  return steps.filter((step) => readStateOf(step.id, currentId, marks) !== 'unread').length;
}

/** One entry of a chapter's list in the contents: an event, or several folded into one line. */
export type ContentsEntry<T> =
  | { readonly kind: 'row'; readonly step: T }
  | {
      readonly kind: 'fold';
      /** The first folded event's id, to tell one fold from another. */
      readonly key: string;
      /** `read`: events read before ("+ 4 more read"); `more`: the rest of a long chapter. */
      readonly folds: 'read' | 'more';
      readonly steps: readonly T[];
    };

/** How many read events a chapter lists before the rest fold into "+ N more read". */
export const READ_SHOWN = 3;
/** How many events a chapter lists before the rest fold into "+ N more"; the one being read always shows. */
export const CHAPTER_SHOWN = 5;
/** A fold stands for at least this many events: one line saying "+ 1 more" saves nothing. */
const MIN_FOLD = 2;

/**
 * The events of one chapter as the contents lists them (W2): read events past the first
 * `READ_SHOWN` fold into one "+ N more read", and what is left past the first `CHAPTER_SHOWN`
 * folds into "+ N more". The event being read is never folded, and events keep their order: a
 * fold takes the place of the events it holds.
 */
export function foldRun<T extends { readonly id: string }>(
  steps: readonly T[],
  currentId: string,
  marks: ReadonlySet<string>,
): ContentsEntry<T>[] {
  const read = steps.filter((step) => readStateOf(step.id, currentId, marks) === 'read');
  const readHidden = read.slice(READ_SHOWN);
  const foldedRead = new Set(
    readHidden.length >= MIN_FOLD ? readHidden.map((step) => step.id) : [],
  );
  const left = steps.filter((step) => !foldedRead.has(step.id));
  const moreHidden = left.slice(CHAPTER_SHOWN).filter((step) => step.id !== currentId);
  const foldedMore = new Set(
    moreHidden.length >= MIN_FOLD ? moreHidden.map((step) => step.id) : [],
  );

  const entries: ContentsEntry<T>[] = [];
  for (const step of steps) {
    const folds = foldedRead.has(step.id) ? 'read' : foldedMore.has(step.id) ? 'more' : null;
    const last = entries[entries.length - 1];
    if (folds === null) {
      entries.push({ kind: 'row', step });
    } else if (last?.kind === 'fold' && last.folds === folds) {
      entries[entries.length - 1] = { ...last, steps: [...last.steps, step] };
    } else {
      entries.push({ kind: 'fold', key: step.id, folds, steps: [step] });
    }
  }
  return entries;
}

/**
 * The events of one chapter that reader v2's card lists before "+ N more": the first
 * `CHAPTER_SHOWN`, or every event up to the one being read when that is later. Like `foldRun`, a
 * fold stands for at least `MIN_FOLD` events, so a single hidden event is shown instead. `more` is
 * what the "+ N more" button opens, in order.
 */
export function firstEvents<T extends { readonly id: string }>(
  steps: readonly T[],
  currentId: string,
): { readonly shown: readonly T[]; readonly more: readonly T[] } {
  const upToCurrent = steps.findIndex((step) => step.id === currentId) + 1;
  const limit = Math.max(CHAPTER_SHOWN, upToCurrent);
  const count = steps.length - limit >= MIN_FOLD ? limit : steps.length;
  return { shown: steps.slice(0, count), more: steps.slice(count) };
}

/** One heading's stretch of the life's timeline: how many events it holds, and whether the reader is in it. */
export interface TimelineSegment {
  /** `null`: the events no heading is entailed to hold, and the undated ones. */
  readonly headingId: string | null;
  readonly events: number;
  readonly current: boolean;
  /** Where the event being read stands among this chapter's events, 0 to 1; `null` in the others. */
  readonly here: number | null;
}

/**
 * Where an event sits in its life (W2's "Where this sits in the life", M2's progress): one
 * segment for each heading that holds events, in the headings' time order, then one for the
 * events no heading holds. A segment is as long as the events it holds, so the timeline shows
 * which heading the event is in and how far through it, and never a date the release does not
 * have. `steps` is the life's events in any one order; `[]` when the event is not among them.
 */
export function lifeTimeline(
  steps: readonly ReadingStep[],
  headingIds: readonly string[],
  currentId: string,
  kind: HeadingKind,
): TimelineSegment[] {
  if (!steps.some((step) => step.id === currentId)) {
    return [];
  }
  const groups = groupByChapter(steps, headingIds, kind);
  const inOrder = [...headingIds, null].flatMap(
    (id) => groups.find((g) => g.headingId === id) ?? [],
  );
  return inOrder.map((group) => {
    const index = group.steps.findIndex((step) => step.id === currentId);
    return {
      headingId: group.headingId,
      events: group.steps.length,
      current: index !== -1,
      here: index === -1 ? null : (index + 0.5) / group.steps.length,
    };
  });
}
