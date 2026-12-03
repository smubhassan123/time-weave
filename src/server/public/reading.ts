import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { ageYears, labelDateYears, labelDates } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import type {
  ContentsOrder,
  ContentsResponse,
  EventResponse,
  NumrangeBounds,
  ParticipationDetail,
  ReadingStep,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { getCrossSection } from './cross-section';
import type { PublicDeps } from './deps';
import { getContents } from './entities';
import { getEvent } from './events';
import { extentOfTiming, namesOf } from './views';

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

export interface ReadingChapter {
  readonly id: string;
  readonly title: string;
  readonly years: DateWords | null;
}

/** A life's contents: its chapters and events in the chosen order (W2 rail, M3). */
export interface ReadingContents {
  readonly release: number;
  readonly life: Names & { readonly id: string };
  /** The order the rows are in: the author's telling only when the life has one. */
  readonly order: ContentsOrder;
  readonly hasTelling: boolean;
  readonly chapters: readonly ReadingChapter[];
  readonly items: readonly ReadingRow[];
  /** Events with no calendar bound at all, listed after the others in time order. */
  readonly unplaced: readonly ReadingRow[];
}

const rowOf = (item: ContentsResponse['items'][number]): ReadingRow => ({
  id: item.id,
  chapterId: item.chapterId,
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
  return {
    release: release.number,
    life: { id: lifeId, ...namesOf(entity) },
    order,
    hasTelling,
    chapters: contents.chapters.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      years: labelDateYears(extentOfTiming(chapter.timing)),
    })),
    items: contents.items.map(rowOf),
    unplaced: contents.unplaced.map(rowOf),
  };
}

/** The age in whole years at an event, in each year type, as words: "Age 52 to 54". */
export interface AgeWords {
  readonly lunar: string;
  readonly solar: string;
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

/** Someone who shared the event: the name in both scripts and the part they played. */
export interface ReadingOther extends Names {
  readonly id: string;
  readonly role: string;
}

/** How many of the others are shown before "and N more". */
export const OTHERS_SHOWN = 8;

export interface ReadingEvent {
  readonly release: number;
  readonly event: EventResponse['event'];
  /** The life's own parts in the event, led by the narrative. Empty when it took no part. */
  readonly parts: readonly ParticipationDetail[];
  /** The event's dates in both calendars; `null` for an event with no calendar bound. */
  readonly dates: DateWords | null;
  readonly age: AgeWords | null;
  /** The dating rules of the author that the event's bounds rest on. */
  readonly datingRules: number;
  readonly others: {
    /** Every other participation in the event (the life's own are not counted). */
    readonly total: number;
    readonly shown: readonly ReadingOther[];
  };
}

/** The distinct rules of the author (not built-in ones) in the explanations' derivations. */
function datingRulesOf(explanations: EventResponse['event']['explanations']): number {
  const rules = explanations.flatMap((explanation) => explanation.derivation?.ruleIds ?? []);
  return new Set(rules.filter((rule) => !rule.startsWith('builtin:'))).size;
}

/**
 * One event of a life, read as that life (plan 2.9): its own part first, then the shared event,
 * then the first of the others. The age is the engine's bound on the event's start minus the
 * life's birth, so an unknown birth or date gives none.
 */
export async function getReadingEvent(
  deps: PublicDeps,
  release: PublishedRelease,
  lifeId: string,
  eventId: string,
): Promise<ReadingEvent> {
  const [response, crossSection] = await Promise.all([
    getEvent(deps, release, eventId, lifeId),
    getCrossSection(deps, release, {
      entities: [lifeId],
      at: { kind: 'event', eventId },
      ages: 'lunar',
    }),
  ]);
  const { event, participants } = response;
  const shown = participants.items.slice(0, OTHERS_SHOWN);
  const people = await deps.repos.content.entities(
    release,
    shown.map((mark) => mark.entityId),
  );
  return {
    release: release.number,
    event,
    parts: response.perspective?.participations ?? [],
    dates: labelDates(extentOfTiming(event.timing)),
    age: ageWordsOf(crossSection.entries[0]?.age?.seconds ?? null),
    datingRules: datingRulesOf(event.explanations),
    others: {
      total: participants.total,
      shown: shown.flatMap((mark) => {
        const person = people.find((candidate) => candidate.id === mark.entityId);
        return person === undefined
          ? []
          : [{ id: person.id, ...namesOf(person), role: mark.roleLabel }];
      }),
    },
  };
}
