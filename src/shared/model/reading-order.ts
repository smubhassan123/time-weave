import type { ContentsOrder } from './public-api';
import { readMarkOf } from './reader-cookie';

/**
 * Reading a life event by event (M36): the order its events are read in, where the reader is in
 * it, which chapters its events fall under, and what has been read. Plain functions over lists,
 * so the server page and the browser work out the same answers.
 */

/** One event of a life's reading order, with the chapter the engine entails it lies in, if any. */
export interface ReadingStep {
  readonly id: string;
  readonly chapterId: string | null;
}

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

/** Events under one chapter (`null`: none the engine entails). */
export interface ChapterRun<T> {
  readonly chapterId: string | null;
  readonly steps: readonly T[];
}

/**
 * The events of a life in time order grouped as the contents shows them: one group for each
 * chapter, with its events in reading order, and one group for the events no chapter is entailed
 * to hold. A group stands where its first event is read, so the contents start where reading
 * does. A chapter heading never covers an event the engine does not entail is inside it.
 */
export function groupByChapter<T extends ReadingStep>(
  steps: readonly T[],
  chapterIds: readonly string[],
): ChapterRun<T>[] {
  const known = new Set(chapterIds);
  const groups = new Map<string | null, T[]>();
  for (const step of steps) {
    const chapterId = step.chapterId !== null && known.has(step.chapterId) ? step.chapterId : null;
    groups.set(chapterId, [...(groups.get(chapterId) ?? []), step]);
  }
  return [...groups].map(([chapterId, grouped]) => ({ chapterId, steps: grouped }));
}

/**
 * The events of the author's telling grouped as it is read: a new group starts whenever the
 * chapter changes, so the sequence the author chose is kept and a chapter can come back.
 */
export function runsByChapter<T extends ReadingStep>(steps: readonly T[]): ChapterRun<T>[] {
  const runs: { chapterId: string | null; steps: T[] }[] = [];
  for (const step of steps) {
    const last = runs[runs.length - 1];
    if (last?.chapterId !== step.chapterId) {
      runs.push({ chapterId: step.chapterId, steps: [step] });
    } else {
      last.steps.push(step);
    }
  }
  return runs;
}

/**
 * The events of a life as the contents groups them: the author's telling keeps its own sequence
 * (`runsByChapter`), time order reads as chapters (`groupByChapter`). `order` is `undefined` for
 * a list that has no telling, such as a reading path's steps.
 */
export function chapterGroups<T extends ReadingStep>(
  order: ContentsOrder | undefined,
  steps: readonly T[],
  chapterIds: readonly string[],
): ChapterRun<T>[] {
  return order === 'telling' ? runsByChapter(steps) : groupByChapter(steps, chapterIds);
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

/** One chapter's stretch of the life's timeline: how many events it holds, and whether the reader is in it. */
export interface TimelineSegment {
  /** `null`: the events no chapter is entailed to hold, and the undated ones. */
  readonly chapterId: string | null;
  readonly events: number;
  readonly current: boolean;
  /** Where the event being read stands among this chapter's events, 0 to 1; `null` in the others. */
  readonly here: number | null;
}

/**
 * Where an event sits in its life (W2's "Where this sits in the life", M2's progress): one
 * segment for each chapter that holds events, in the chapters' time order, then one for the
 * events no chapter holds. A segment is as long as the events it holds, so the timeline shows
 * which chapter the event is in and how far through it, and never a date the release does not
 * have. `steps` is the life's events in any one order; `[]` when the event is not among them.
 */
export function lifeTimeline(
  steps: readonly ReadingStep[],
  chapterIds: readonly string[],
  currentId: string,
): TimelineSegment[] {
  if (!steps.some((step) => step.id === currentId)) {
    return [];
  }
  const groups = groupByChapter(steps, chapterIds);
  const inOrder = [...chapterIds, null].flatMap(
    (id) => groups.find((g) => g.chapterId === id) ?? [],
  );
  return inOrder.map((group) => {
    const index = group.steps.findIndex((step) => step.id === currentId);
    return {
      chapterId: group.chapterId,
      events: group.steps.length,
      current: index !== -1,
      here: index === -1 ? null : (index + 0.5) / group.steps.length,
    };
  });
}
