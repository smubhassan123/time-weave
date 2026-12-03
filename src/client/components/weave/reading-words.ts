import { ageLabel, ageYears, exactInstant, labelDateYears, labelDates } from '@/shared/calendar';
import type { AxisWindow, BareEra } from '@/shared/calendar';
import { assertNever, fillTemplate } from '@/shared/helpers';
import type {
  ComparisonResponse,
  CrossSectionAt,
  CrossSectionKnown,
  CrossSectionResponse,
  DisplaySettings,
} from '@/shared/model';
import { strings } from '@/shared/strings';
import { addRational, formatRational, negateRational, parseRational } from '@/shared/timing';

import type { Words } from './date-words';

const text = strings.weave.reading.status;

type Entry = CrossSectionResponse['entries'][number];
type Membership = Entry['office'][number];
/** Whole years, as the calendar reads them: no upper limit when `maxYears` is `null`. */
interface Years {
  readonly minYears: number;
  readonly maxYears: number | null;
}

/** Both sides of a moment or of the end of a life: a side the release does not bound is `null`. */
export interface Sides {
  readonly lower: string | null;
  readonly upper: string | null;
}

/**
 * The years between the end of a life and a moment, from the windows of both, rounded outward
 * (plan 9.3: a missing bound stays missing). `null` when neither side can be bounded or the
 * calendar has no reading of it.
 */
export function yearsSinceDeath(
  death: Sides,
  moment: Sides,
  kind: CrossSectionResponse['ages'],
): Years | null {
  const lower =
    moment.lower === null || death.upper === null
      ? null
      : formatRational(
          addRational(parseRational(moment.lower), negateRational(parseRational(death.upper))),
        );
  const upper =
    moment.upper === null || death.lower === null
      ? null
      : formatRational(
          addRational(parseRational(moment.upper), negateRational(parseRational(death.lower))),
        );
  if (lower === null && upper === null) {
    return null;
  }
  const window: AxisWindow = {
    lower,
    lowerInclusive: lower !== null,
    upper,
    upperInclusive: upper !== null,
  };
  return ageYears(window, kind);
}

/** "Had died between 5 and 6 lunar years before", or only "Had died" when no bound is known. */
function deceasedWords(since: Years | null, kind: CrossSectionResponse['ages']): string {
  if (since === null || (since.minYears === 0 && since.maxYears === null)) {
    return text.deceased;
  }
  return since.maxYears === 0
    ? text.deceasedWithinYear
    : fillTemplate(text.deceasedBefore, { years: ageLabel(kind, since) });
}

/** What is known of a life that is neither shown alive, unborn, nor dead: only what is entailed. */
function possiblyWords(known: CrossSectionKnown): string {
  const parts = [known.bornByStart ? text.bornByThen : text.maybeNotBorn];
  // An ongoing life has no death to wonder about.
  if (known.aliveAtStart !== null && !known.aliveAtStart && known.diedBeforeStart !== true) {
    parts.push(text.maybeDied);
  }
  return fillTemplate(text.possibly, { known: parts.join('; ') });
}

function withAge(status: string, entry: Entry, kind: CrossSectionResponse['ages']): string {
  const years = entry.age?.years ?? null;
  return years === null
    ? status
    : fillTemplate(text.aged, { status, years: ageLabel(kind, years) });
}

/** The words for a life's status at the moment: one for every status the cross-section has. */
export function statusWords(
  entry: Entry,
  kind: CrossSectionResponse['ages'],
  sinceDeath: Years | null,
): string {
  switch (entry.status) {
    case 'alive':
      return withAge(text.alive, entry, kind);
    case 'not_yet_born':
      return text.notYetBorn;
    case 'deceased':
      return deceasedWords(sinceDeath, kind);
    case 'begins_during':
      return text.beginsDuring;
    case 'ends_during':
      return withAge(text.endsDuring, entry, kind);
    case 'possibly':
      return possiblyWords(entry.known);
    default:
      return assertNever(entry.status);
  }
}

/** One office or residence that definitely or possibly holds the moment. */
function membershipWords(template: string, titles: ReadonlyMap<string, string>, item: Membership) {
  const title = titles.get(item.eventId);
  if (title === undefined) {
    return [];
  }
  const words = fillTemplate(template, { title });
  return [
    item.membership === 'possibly' ? fillTemplate(text.possiblyMark, { text: words }) : words,
  ];
}

/** A life at the moment, in words: its status and age, its roles in the event, offices, and residences. */
export interface LifeLine {
  readonly entityId: string;
  readonly words: string;
}

/**
 * The sides of the moment a cursor names: a date is itself, a span its two ends, and an event
 * the window of its start (the released timing, never an invented date).
 */
function sidesOf(at: CrossSectionAt, comparison: ComparisonResponse): Sides {
  switch (at.kind) {
    case 'instant':
      return { lower: at.at, upper: at.at };
    case 'span':
      return { lower: at.from, upper: at.to };
    case 'event': {
      const start = comparison.events.find((event) => event.id === at.eventId)?.timing.start;
      return { lower: start?.lower ?? null, upper: start?.upper ?? null };
    }
    default:
      return assertNever(at);
  }
}

/**
 * Every life of a cross-section in words (plan 9.3), in the order the answer lists them. How long
 * ago a dead life died is read from the end of its own lifespan in the weave, since the
 * cross-section answers only that it had died.
 */
export function lifeLines(
  response: CrossSectionResponse,
  comparison: ComparisonResponse,
  at: CrossSectionAt,
): LifeLine[] {
  const titles = new Map(response.events.map((event) => [event.id, event.title]));
  const moment = sidesOf(at, comparison);
  return response.entries.map((entry) => {
    const lifespanId = comparison.lanes.find(
      (lane) => lane.entityId === entry.entityId,
    )?.lifespanEventId;
    const end = comparison.events.find((event) => event.id === lifespanId)?.timing.end;
    const since =
      entry.status === 'deceased' && end !== undefined
        ? yearsSinceDeath(end, moment, response.ages)
        : null;
    const roles = [...new Set(entry.roles.map((part) => part.roleLabel))].map((role) =>
      fillTemplate(text.role, { role }),
    );
    return {
      entityId: entry.entityId,
      words: [
        statusWords(entry, response.ages, since),
        ...roles,
        ...entry.office.flatMap((item) => membershipWords(text.office, titles, item)),
        ...entry.residence.flatMap((item) => membershipWords(text.residence, titles, item)),
      ].join(' · '),
    };
  });
}

/** The period or periods that hold the moment, "Medinan phase", or "Possibly Medinan phase". */
export function eraWords(response: CrossSectionResponse): string | null {
  const era = response.entries[0]?.era ?? [];
  const names = (membership: 'definitely' | 'possibly') =>
    era.flatMap((item) =>
      item.membership === membership
        ? (response.events.find((event) => event.id === item.eventId)?.title ?? [])
        : [],
    );
  const reading = strings.weave.reading;
  const words = [
    ...names('definitely').map((title) => fillTemplate(reading.era, { era: title })),
    ...names('possibly').map((title) => fillTemplate(reading.eraPossibly, { era: title })),
  ];
  return words.length === 0 ? null : words.join(' · ');
}

/**
 * The moment of a date or span cursor in both calendars: the day for a date ("17 Ramaḍān 2 AH"),
 * the years the span covers for a span. An event cursor has the event's own words, so it is `null`.
 */
export function cursorWords(at: CrossSectionAt): Words | null {
  switch (at.kind) {
    case 'event':
      return null;
    case 'instant':
      return labelDates(exactInstant(at.at));
    case 'span':
      return labelDateYears({
        lower: at.from,
        lowerInclusive: true,
        upper: at.to,
        upperInclusive: false,
      });
    default:
      return assertNever(at);
  }
}

/** The calendar the reader's dates setting shows first: the one a bare year is read in. */
export const firstEra = (dates: DisplaySettings['dates']): BareEra =>
  dates.startsWith('ce') ? 'ce' : 'ah';
