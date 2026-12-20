import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { ageYears, labelDateYears, labelDates } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import { joinNames } from '@/shared/model';
import type {
  AgeWords,
  ContentsOrder,
  ContentsResponse,
  Endpoint,
  EventResponse,
  HeadingKind,
  NumrangeBounds,
  ParticipantEntity,
  ReadingEvent,
  ReadingStep,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { getComparisons } from './comparisons';
import { getCrossSection } from './cross-section';
import { dateRulesOf, dateWordingsOf } from './date-notes';
import type { PublicDeps } from './deps';
import { getContents } from './entities';
import { getEvent } from './events';
import { howWeKnowClaims } from './how-we-know';
import { dateSources } from './sources';
import { getSubEvents } from './sub-events';
import { extentOfTiming, namesOf, participantEntityOf, timingAtEnd } from './views';

/**
 * What the reading pages of a life show (W2, M2, M3), put together from the public read services
 * so a page makes no query of its own. Like every public read it holds nothing of the reader:
 * display choices (dates, ages, names) are all rendered and CSS shows the reader's pick.
 */

type Names = ReturnType<typeof namesOf>;

/** A row of the contents: an event of the life, in the order it is read. */
export interface ReadingRow extends ReadingStep {
  readonly title: string;
  /** The years of the event in both calendars; `null` when it has none, or only one side. */
  readonly years: DateWords | null;
}

/** What events are grouped under: a chapter of the life, or a period of history. */
export interface ReadingHeading {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
  /** The period or periods a chapter is in, for the small text under its title; `null` for none, and for a period. */
  readonly caption: string | null;
}

/** A life's contents: its headings and events in the chosen order (W2 rail, M3). */
export interface ReadingContents {
  readonly release: number;
  readonly life: Names & { readonly id: string };
  /** The order the rows are in: the author's telling only when the life has one. */
  readonly order: ContentsOrder;
  readonly hasTelling: boolean;
  /** One level of headings: the life's chapters, or the periods of history when it has no chapters. */
  readonly kind: HeadingKind;
  readonly headings: readonly ReadingHeading[];
  /** Every placed period, to name where an event is whatever the headings are. */
  readonly periods: readonly ReadingHeading[];
  readonly items: readonly ReadingRow[];
  /** Events with no calendar bound at all, listed after the others in time order. */
  readonly unplaced: readonly ReadingRow[];
}

/** How many periods a chapter's caption names before it counts the rest. */
const CAPTION_PERIODS = 3;

/** The periods of a chapter in small text: "The Meccan period → The Medinan period", or `null` for none. */
function periodsCaption(
  periods: ContentsResponse['periods'],
  periodIds: readonly string[],
): string | null {
  const titles = periodIds.flatMap((id) => periods.find((period) => period.id === id)?.title ?? []);
  const { periodsJoin, periodsMore } = strings.reading.contents;
  return joinNames(titles, CAPTION_PERIODS, { join: periodsJoin, more: periodsMore });
}

const rowOf = (item: ContentsResponse['items'][number]): ReadingRow => ({
  id: item.id,
  chapterId: item.chapterId,
  periodId: item.periodId,
  title: item.title,
  years: labelDateYears(extentOfTiming(item.timing)),
});

/**
 * The contents of a life in the order asked for. A life with no telling of its own is read in
 * time order whatever is asked, so a shared link to a telling never leads to an error page.
 */
export async function getReadingContents(
  deps: PublicDeps,
  release: PublishedRelease,
  lifeId: string,
  requested: ContentsOrder,
): Promise<ReadingContents> {
  const { content } = deps.repos;
  const [entity] = await content.entities(release, [lifeId]);
  if (entity === undefined) {
    throw new AppError('not_found', 'That life is not in this release.');
  }
  const hasTelling = (await content.pathsOfPerspective(release, lifeId)).length > 0;
  const order = hasTelling ? requested : 'time';
  const contents = await getContents(deps, release, lifeId, { order, path: undefined });
  const headingFrom = (summary: ContentsResponse['periods'][number], caption: string | null) => ({
    id: summary.id,
    title: summary.title,
    years: labelDateYears(extentOfTiming(summary.timing)),
    caption,
  });
  const periods = contents.periods.map((period) => headingFrom(period, null));
  const kind = contents.chapters.length === 0 ? 'period' : 'chapter';
  return {
    release: release.number,
    life: { id: lifeId, ...namesOf(entity) },
    order,
    hasTelling,
    kind,
    headings:
      kind === 'period'
        ? periods
        : contents.chapters.map((chapter) =>
            headingFrom(chapter, periodsCaption(contents.periods, chapter.periodIds)),
          ),
    periods,
    items: contents.items.map(rowOf),
    unplaced: contents.unplaced.map(rowOf),
  };
}

function ageText(years: ReturnType<typeof ageYears>): string | null {
  if (years === null) {
    return null;
  }
  const words = strings.reading.age;
  const { minYears, maxYears } = years;
  if (maxYears === null) {
    // No limit at all says nothing about the age.
    return minYears === 0 ? null : fillTemplate(words.atLeast, { min: minYears });
  }
  return minYears === maxYears
    ? fillTemplate(words.exact, { years: minYears })
    : fillTemplate(words.range, { min: minYears, max: maxYears });
}

/**
 * The age bound the engine gives (axis seconds between the birth and the event) read in lunar
 * and in solar years, or `null` when the release has no bound or either type has no reading.
 */
export function ageWordsOf(age: NumrangeBounds | null): AgeWords | null {
  if (age === null) {
    return null;
  }
  const lunar = ageText(ageYears(age, 'lunar'));
  const solar = ageText(ageYears(age, 'solar'));
  return lunar === null || solar === null ? null : { lunar, solar };
}

/** How many of the cast, besides who leads, the "Read as" switcher offers by name. */
const OFFERED_FROM_CAST = 2;

/** Everyone in the event with a headline or an account of their own, in the author's order. */
async function entitiesWithText(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
): Promise<ParticipantEntity[]> {
  const { content } = deps.repos;
  const ids = await content.participantsWithText(release, eventId);
  const found = new Map(
    (await content.entities(release, ids)).map((entity) => [entity.id, entity]),
  );
  return ids.flatMap((id) => {
    const entity = found.get(id);
    return entity === undefined ? [] : [participantEntityOf(entity)];
  });
}

/** The distinct rules of the author (not built-in ones) in the explanations' derivations. */
function datingRulesOf(explanations: EventResponse['event']['explanations']): number {
  const rules = explanations.flatMap((explanation) => explanation.derivation?.ruleIds ?? []);
  return new Set(rules.filter((rule) => !rule.startsWith('builtin:'))).size;
}

/**
 * One event read from someone's side (plan 2.9; W8, M10): that entity's own part first, then the
 * shared event, then the first of the others. The event's timing, title and sources are the same
 * for every perspective, so only the parts, the age, and the claims about the entity change.
 * `perspective` is the entity read as (`undefined`: everyone), and `life` the life in view, if any.
 * The age is the engine's bound on the event's start minus the entity's birth, so an unknown
 * birth or date gives none. `endpoint` reads one end of the event (a step at the birth or the
 * death of a life): its date is that end's alone, and there is no age.
 */
export async function getReadingEvent(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
  options: {
    readonly perspective: string | undefined;
    readonly life: string | undefined;
    readonly endpoint?: Endpoint | null | undefined;
  },
): Promise<ReadingEvent> {
  const { content } = deps.repos;
  const response = await getEvent(deps, release, eventId, options.perspective);
  const { event, participants } = response;
  const led = response.perspective?.entityId;
  const [crossSection, comparisons, within, ownParts, lifeParts, people, dateRules, written] =
    await Promise.all([
      led === undefined
        ? null
        : getCrossSection(deps, release, {
            entities: [led],
            at: { kind: 'event', eventId },
            ages: 'lunar',
          }),
      led === undefined
        ? []
        : getComparisons(deps, release, led, { id: eventId, title: event.title }),
      getSubEvents(deps, release, eventId, led),
      led === undefined ? [] : content.participations(release, [led], eventId),
      options.life === undefined ? [] : content.participations(release, [options.life], eventId),
      content.entities(
        release,
        [options.life, led].flatMap((id) => (id === undefined ? [] : [id])),
      ),
      content.dateRules(release, [eventId]),
      entitiesWithText(deps, release, eventId),
    ]);
  const named = (id: string | undefined) => {
    const found = people.find((person) => person.id === id);
    return found === undefined ? [] : [participantEntityOf(found)];
  };
  const lead = named(led)[0] ?? null;
  const roles = await content.roles(ownParts.map((row) => row.role_key));
  const endpoint = options.endpoint ?? null;
  const timing = timingAtEnd(event.timing, endpoint);
  const dates = labelDates(extentOfTiming(timing));
  const age = endpoint === null ? ageWordsOf(crossSection?.entries[0]?.age?.seconds ?? null) : null;

  const offered = [
    ...(lifeParts.length === 0 ? [] : named(options.life)),
    ...(lead === null ? [] : [lead]),
    ...participants.entities.slice(0, OFFERED_FROM_CAST),
  ];
  return {
    release: release.number,
    event,
    perspective: lead,
    parts: response.perspective?.participations ?? [],
    dates,
    dateWordings: dateWordingsOf(dateRules, eventId, endpoint),
    dateSources: await dateSources(deps, release, dateRulesOf(dateRules, eventId, endpoint)),
    age,
    claims: howWeKnowClaims({
      timing,
      dates,
      datingRules: datingRulesOf(event.explanations),
      perspective:
        lead === null
          ? null
          : {
              name: lead.name,
              parts: ownParts.map((row) => ({
                roleLabel: roles.get(row.role_key)?.label ?? row.role_key,
                timingProperty: roles.get(row.role_key)?.timingProperty ?? 'none',
                impliedRulesEnabled: row.implied_rules_enabled,
              })),
            },
      age,
    }),
    readAs: offered.filter(
      (entity, index) => offered.findIndex((o) => o.id === entity.id) === index,
    ),
    readAsText: [
      ...(lifeParts.length === 0 ? [] : named(options.life)),
      ...written.filter((entity) => entity.id !== options.life),
    ],
    within,
    comparisons,
    participants,
    composition: response.composition,
  };
}
