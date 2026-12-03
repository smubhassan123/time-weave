import { readYear } from '@/shared/calendar';
import type { AxisWindow, BareEra } from '@/shared/calendar';

/** What the reader asked to jump to: a year of a calendar, an event of the weave, or nothing known. */
export type JumpTarget =
  | { readonly kind: 'year'; readonly window: AxisWindow; readonly label: string }
  | { readonly kind: 'event'; readonly eventId: string; readonly title: string }
  | { readonly kind: 'none' };

/** An event the weave draws, as a name to jump to. */
export interface JumpEvent {
  readonly eventId: string;
  readonly title: string;
}

/**
 * A name as it is searched: without case, accents, or the marks of transliteration (ʿ, ʾ, ’,
 * dots under letters), and with every other run of non-letters as one space. "Badr", "badr" and
 * "ʿAlī" are the same as they are typed without the marks.
 */
export function fold(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[ʿʾʼ'’‘`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** How well a title answers what was typed: 0 is the same words, then a start, a word, any part. */
function rank(title: string, wanted: string): number | null {
  if (title === wanted) {
    return 0;
  }
  if (title.startsWith(wanted)) {
    return 1;
  }
  if (` ${title}`.includes(` ${wanted}`)) {
    return 2;
  }
  return title.includes(wanted) ? 3 : null;
}

/**
 * Reads what a reader typed in "Jump to…" (plan 9.3): a year ("5 AH", "625 CE", "44 BCE"; a bare
 * number is a year of `bareEra`, see `readYear`), or else the name of an event in the weave. Of the events
 * that answer, the best match wins, and the earliest of equals (`events` is in time order). Words
 * that are neither are `none`: nothing is guessed.
 */
export function parseJump(
  input: string,
  events: readonly JumpEvent[],
  bareEra: BareEra,
): JumpTarget {
  const year = readYear(input, bareEra);
  if (year !== null) {
    return { kind: 'year', ...year };
  }
  const wanted = fold(input);
  if (wanted === '') {
    return { kind: 'none' };
  }
  let best: { event: JumpEvent; score: number } | null = null;
  for (const event of events) {
    const score = rank(fold(event.title), wanted);
    if (score !== null && (best === null || score < best.score)) {
      best = { event, score };
    }
  }
  return best === null
    ? { kind: 'none' }
    : { kind: 'event', eventId: best.event.eventId, title: best.event.title };
}
