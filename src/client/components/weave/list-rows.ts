import type { DateWords } from '@/shared/calendar';
import type { ComparisonResponse, EventSummary, ParticipationSummary } from '@/shared/model';

import { noteWords } from './date-words';
import { layoutWeave } from './layout';
import type { Part, PlacedMark, Wash } from './layout';

/**
 * The weave as a table in time order (W10, M12): the same events, dates, and parts the canvas
 * draws, as rows. The rows come from the canvas's own layout, so "shared moments only", the
 * lifespans and periods left out, and every date's words are decided in one place.
 */

export interface ListRow {
  readonly eventId: string;
  readonly title: string;
  /** The date in both calendars; `null` for an event with no calendar bound at all. */
  readonly words: DateWords | null;
  /** The author's wording beside the date: approximate, or still being worked out. */
  readonly notes: readonly string[];
  /** What each of the weave's lives did in it, in lane order. */
  readonly parts: readonly Part[];
}

export interface ListSection {
  /** The period the rows lie in, or `null` for the undated rows and for a weave with no period. */
  readonly period: {
    readonly id: string;
    readonly title: string;
    readonly words: DateWords;
  } | null;
  /** The rows have no date. They are listed apart and in no time order. */
  readonly undated: boolean;
  readonly rows: readonly ListRow[];
}

export interface WeaveListData {
  readonly sections: readonly ListSection[];
  readonly dated: number;
  readonly undated: number;
}

/** What the weave knows of its events that have no date (`Weave['undated']`). */
export interface UndatedEvents {
  readonly events: readonly EventSummary[];
  readonly participations: readonly ParticipationSummary[];
}

const rowOf = (placed: PlacedMark): ListRow => ({
  eventId: placed.eventId,
  title: placed.title,
  words: placed.words,
  notes: noteWords(placed.mark),
  parts: placed.parts,
});

/** The weave's marks in time order, an event once (one mark per life in it). */
export function eventsInOrder(marks: readonly PlacedMark[]): PlacedMark[] {
  return [...new Map(marks.map((mark) => [mark.eventId, mark])).values()].sort(
    (a, b) => a.y0 - b.y0 || a.y1 - b.y1,
  );
}

/**
 * The period that holds an event: one holds it only where every moment the event could be is
 * inside the part of the period that is certain; the innermost such period names it.
 */
export function periodOf(mark: PlacedMark, washes: readonly Wash[]): Wash | undefined {
  return washes
    .filter(({ core }) => core !== null && core.y0 <= mark.y0 && mark.y1 <= core.y1)
    .sort((a, b) => a.y1 - a.y0 - (b.y1 - b.y0))[0];
}

/**
 * The list of a weave. The current weave's list leaves out the events its canvas would crowd out
 * (`layoutWeave` drops them); weave v2's storyline draws every event, so its list asks for
 * `everyEvent` and the two agree.
 */
export function listOfWeave(
  comparison: ComparisonResponse,
  undated: UndatedEvents,
  sharedOnly: boolean,
  everyEvent = false,
): WeaveListData {
  const layout = layoutWeave(comparison, new Set(), {
    mode: 'lanes',
    sharedOnly,
    ...(everyEvent ? { keep: new Set(comparison.events.map((event) => event.id)) } : {}),
  });
  // One mark per life in an event: the event is one row.
  const placed = eventsInOrder(layout.marks);

  const sections: { period: ListSection['period']; undated: boolean; rows: ListRow[] }[] = [];
  let last: string | null | undefined;
  for (const mark of placed) {
    const wash = periodOf(mark, layout.washes);
    const key = wash?.eventId ?? null;
    if (last !== key || sections.length === 0) {
      sections.push({
        period:
          wash === undefined ? null : { id: wash.eventId, title: wash.title, words: wash.words },
        undated: false,
        rows: [],
      });
      last = key;
    }
    sections[sections.length - 1]?.rows.push(rowOf(mark));
  }

  const lane = new Map(comparison.lanes.map((one, index) => [one.entityId, index]));
  const undatedRows = undated.events
    .map((event): ListRow => ({
      eventId: event.id,
      title: event.title,
      words: null,
      notes: [],
      parts: undated.participations
        .flatMap((part) => {
          const laneIndex = lane.get(part.entityId);
          return part.eventId === event.id && laneIndex !== undefined
            ? [{ laneIndex, role: part.roleLabel, headline: part.headline }]
            : [];
        })
        .sort((a, b) => a.laneIndex - b.laneIndex),
    }))
    .filter((row) => !sharedOnly || row.parts.length > 1);
  if (undatedRows.length > 0) {
    sections.push({ period: null, undated: true, rows: undatedRows });
  }
  return { sections, dated: placed.length, undated: undatedRows.length };
}
