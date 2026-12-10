import { boundKind } from '@/shared/model';
import type {
  ComparisonResponse,
  DateNote,
  EventResponse,
  EventSummary,
  EventTiming,
  NumrangeBounds,
  WeavePassage,
  WeavePassages,
} from '@/shared/model';

/** Test support: weave responses written by hand, in days from 1 Muharram 1 AH (axis seconds). */

const DAY_SECONDS = 86_400;
/** Midnight at the start of 19 July 622 (Gregorian), the civil 1 Muharram 1 AH (ADR 0003). */
const ORIGIN = -42_521_587_200;

export const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The axis value of the start of day `day` (day 0 is 1 Muharram 1 AH). */
export const day = (offset: number): string => String(ORIGIN + offset * DAY_SECONDS);

/** `[from, to)` in days; a missing side is open. */
export const between = (from: number | null, to: number | null): NumrangeBounds => ({
  lower: from === null ? null : day(from),
  lowerInclusive: from !== null,
  upper: to === null ? null : day(to),
  upperInclusive: false,
});

/** The exact instant at the start of a day. */
export const exact = (offset: number): NumrangeBounds => ({
  lower: day(offset),
  lowerInclusive: true,
  upper: day(offset),
  upperInclusive: true,
});

interface Spec {
  readonly n: number;
  readonly title?: string;
  readonly kind?: EventSummary['kind'];
  readonly displayClass?: EventSummary['displayClass'];
  /** The window of a momentary event, or the window of the start of a duration. */
  readonly start: NumrangeBounds;
  readonly end?: NumrangeBounds;
  readonly basis?: EventTiming['basis'];
}

export function event(spec: Spec): EventSummary {
  const end = spec.end ?? spec.start;
  const timing: EventTiming = {
    start: spec.start,
    end,
    status: boundKind({
      lower: spec.start.lower,
      lowerInclusive: spec.start.lowerInclusive,
      upper: end.upper,
      upperInclusive: end.upperInclusive,
    }),
    basis: spec.basis ?? 'source',
    explanationId: null,
  };
  return {
    id: id(spec.n),
    title: spec.title ?? `Event ${String(spec.n)}`,
    kind: spec.kind ?? 'momentary',
    displayClass: spec.displayClass ?? 'event',
    timing,
  };
}

export const NOTE_NONE: DateNote = { precision: null, approximate: [], pending: [] };
export const note = (extra: Partial<DateNote>): DateNote => ({ ...NOTE_NONE, ...extra });

interface Life {
  readonly n: number;
  /** The window of the birth and of the death. */
  readonly born: NumrangeBounds;
  readonly died: NumrangeBounds;
}

/** A comparison of lives with their lifespans, events, who took part, and the period bands. */
export function comparison(options: {
  readonly lives: readonly Life[];
  readonly events?: readonly EventSummary[];
  /** `[life n, event n, role]` for each part. */
  readonly parts?: readonly (readonly [number, number, string?])[];
  readonly periods?: readonly EventSummary[];
  readonly notes?: Readonly<Record<number, DateNote>>;
}): ComparisonResponse {
  const lifespans = options.lives.map((life) =>
    event({
      n: life.n + 1000,
      title: `Life ${String(life.n)}`,
      kind: 'duration',
      displayClass: 'lifespan',
      start: life.born,
      end: life.died,
    }),
  );
  const periods = options.periods ?? [];
  return {
    release: 1,
    axis: { unit: 'second', policyVersion: 'civil-axis-v1', displayCalendars: ['hijri', 'ce'] },
    lanes: options.lives.map((life, index) => ({
      entityId: id(life.n),
      type: 'person',
      lifespanEventId: lifespans[index]?.id ?? id(0),
    })),
    events: [...lifespans, ...(options.events ?? []), ...periods],
    participations: (options.parts ?? []).map(([lifeN, eventN, role]) => ({
      entityId: id(lifeN),
      eventId: id(eventN),
      role: role ?? 'participant',
      roleLabel: role ?? 'Participant',
      headline: null,
    })),
    periods: periods.map((period) => ({ id: period.id, eventId: period.id })),
    dateNotes: Object.fromEntries(
      Object.entries(options.notes ?? {}).map(([n, value]) => [id(Number(n)), value]),
    ),
    orderSummary: {},
    nextCursor: null,
  };
}

/**
 * A passage as the weave's bands place it: revealed (Quran) or said (hadith) during the events
 * numbered `eventNs`, or, with `eraN`, placed across the Medinan phase whose period event is numbered `eraN`.
 */
export function passage(
  n: number,
  referenceText: string,
  options: {
    readonly kind?: WeavePassage['kind'];
    readonly eventNs?: readonly number[];
    readonly eraN?: number;
  } = {},
): WeavePassage {
  return {
    id: id(n),
    kind: options.kind ?? 'quran',
    referenceText,
    eventIds: (options.eventNs ?? []).map(id),
    era:
      options.eraN === undefined
        ? null
        : { key: 'medinan-phase', name: 'Medinan phase', eventId: id(options.eraN) },
  };
}

/** What the weave knows of passages: the passages, the events they are placed at, and the tagged events. */
export function weavePassages(options: {
  readonly passages: readonly WeavePassage[];
  readonly events: readonly EventSummary[];
  readonly tagged?: readonly number[];
  readonly notes?: Readonly<Record<number, DateNote>>;
}): WeavePassages {
  return {
    taggedEventIds: (options.tagged ?? []).map(id),
    passages: options.passages,
    events: options.events,
    dateNotes: Object.fromEntries(
      Object.entries(options.notes ?? {}).map(([n, value]) => [id(Number(n)), value]),
    ),
  };
}

/** A person in an event as its own route lists them: `n` is the life's number (`id(n)`). */
export interface PersonSpec {
  readonly n: number;
  readonly name: string;
  readonly role: string;
  readonly headline?: string | null;
}

/**
 * An event as its own route answers (`GET /r/{release}/events/{id}`, read as no one): the people
 * listed in the order given, of whom `total` are in the event, and `passages` passages tied to it.
 */
export function eventResponse(
  eventN: number,
  options: {
    readonly title: string;
    readonly people: readonly PersonSpec[];
    readonly total?: number;
    readonly summary?: string | null;
    readonly bodyHtml?: string | null;
    readonly passages?: number;
  },
): EventResponse {
  const { timing } = event({ n: eventN, start: exact(0) });
  return {
    release: 5,
    perspective: null,
    event: {
      id: id(eventN),
      slug: `event-${String(eventN)}`,
      title: options.title,
      titleAr: null,
      kind: 'momentary',
      displayClass: 'event',
      summary: options.summary ?? null,
      bodyHtml: options.bodyHtml ?? null,
      place: null,
      look: 'default',
      attachments: [],
      timing,
      explanations: [],
      sources: [],
      passages: Array.from({ length: options.passages ?? 0 }, (_, at) => ({
        id: id(900 + at),
        kind: 'quran' as const,
        reference: `8:${String(at + 1)}`,
        relation: 'revealed_during' as const,
        translation: 'A verse.',
      })),
    },
    participants: {
      items: options.people.map((person) => ({
        entityId: id(person.n),
        eventId: id(eventN),
        role: person.role.toLowerCase(),
        roleLabel: person.role,
        headline: person.headline ?? null,
      })),
      entities: options.people.map((person) => ({
        id: id(person.n),
        type: 'person' as const,
        name: person.name,
        arabic: null,
        honorificKey: null,
        avatarKey: null,
      })),
      total: options.total ?? options.people.length,
      nextCursor: null,
    },
    composition: { people: options.people.length, groups: 0, roles: [] },
  };
}
