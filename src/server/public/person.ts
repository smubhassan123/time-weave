import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import { ageYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { entityNamesV1Schema, personNameParts } from '@/shared/conventions';
import type { PersonNamePart } from '@/shared/conventions';
import { compareText, fillTemplate, plural } from '@/shared/helpers';
import { distinctSources, lifeAtAGlance, readingOrder } from '@/shared/model';
import type { EntityType, GlanceRow, NumrangeBounds, Source } from '@/shared/model';
import { strings } from '@/shared/strings';
import { pointId, toNumrangeBounds } from '@/shared/timing';

import { dateRulesOf, dateWordingsOf } from './date-notes';
import type { PublicDeps } from './deps';
import { getContents, getEntity } from './entities';
import { releasedLives } from './home';
import { dateSources } from './sources';
import { loadQueries } from './stored-graph';
import { undatedEventsOf } from './undated';
import type { UndatedEvent } from './undated';
import { extentOfTiming, namesOf } from './views';

/**
 * What a person's page shows (W7, M9), put together from the public read services like the
 * reading pages are. It holds nothing of the reader: dates and years are rendered in both
 * calendars and lunar and solar, and CSS shows the reader's pick.
 */

type Names = ReturnType<typeof namesOf>;

/** How many lives "shared the most with" lists. */
export const SHARED_MOST_SHOWN = 3;

/** How many undated events the page names before "and N more". */
export const UNDATED_NAMED = 3;

/** A phase or an office of the life, with the events that lie in it. */
export interface PersonChapter {
  readonly id: string;
  readonly title: string;
  readonly office: boolean;
  readonly when: DateWords | null;
  readonly events: number;
  /** The first event the engine entails lies in it: where reading it begins. */
  readonly firstEventId: string | null;
}

/** Someone who shared the most events with the life. */
export interface PersonSharedWith extends Names {
  readonly id: string;
  readonly shared: number;
}

export interface PersonPath {
  readonly id: string;
  readonly title: string;
  readonly steps: number;
}

/** How long a life lasted, in whole years of each kind, as words. */
export interface LivedWords {
  readonly lunar: string;
  readonly solar: string;
}

export interface Person extends Names {
  readonly release: number;
  readonly id: string;
  readonly type: EntityType;
  readonly summary: string | null;
  /** The person's About as the renderer wrote it, or `null` when the author wrote none. */
  readonly aboutHtml: string | null;
  /** The name parts only a person has, in the order the editor shows them. */
  readonly parts: readonly { readonly part: PersonNamePart; readonly value: string }[];
  /** The other forms of the name: aliases, and the transliterated and English forms. */
  readonly alsoKnownAs: readonly string[];
  /** The events to read in the life (its contents), which is where "Read this life" begins. */
  readonly events: number;
  readonly glance: readonly GlanceRow[];
  /** How long the life lasted, or `null` when the release bounds it neither way. */
  readonly lived: LivedWords | null;
  readonly chapters: readonly PersonChapter[];
  readonly sharedMost: readonly PersonSharedWith[];
  readonly undated: {
    readonly total: number;
    /** The first few, by title. */
    readonly named: readonly UndatedEvent[];
  };
  /** The released paths that pass through an event of the life, or are told as the life. */
  readonly paths: readonly PersonPath[];
  readonly sources: readonly Source[];
}

/**
 * The span of the life in whole years of one kind, from the engine's bound on the end of the
 * lifespan minus its start. A life with no end (it goes on), or no bound either way, has none.
 */
function livedText(
  years: ReturnType<typeof ageYears>,
  kind: keyof typeof strings.person.glance.lived.kinds,
): string | null {
  const words = strings.person.glance.lived;
  if (years === null) {
    return null;
  }
  const { minYears, maxYears } = years;
  const values = { kind: words.kinds[kind] };
  if (maxYears === null) {
    return minYears === 0 ? null : fillTemplate(plural(minYears, words.atLeast), values);
  }
  return minYears === maxYears
    ? fillTemplate(plural(minYears, words.exact), values)
    : fillTemplate(words.range, { ...values, min: minYears, max: maxYears });
}

/** How long a life lasted, from the engine's bound on its length in axis seconds. */
export function livedWordsOf(length: NumrangeBounds): LivedWords | null {
  const words = {
    lunar: livedText(ageYears(length, 'lunar'), 'lunar'),
    solar: livedText(ageYears(length, 'solar'), 'solar'),
  };
  return words.lunar === null || words.solar === null
    ? null
    : { lunar: words.lunar, solar: words.solar };
}

async function livedOf(
  deps: PublicDeps,
  release: PublishedRelease,
  lifespanEventId: string,
  isOngoing: boolean,
): Promise<LivedWords | null> {
  const [resolved] = isOngoing ? [] : await deps.repos.timing.resolved(release, [lifespanEventId]);
  if (resolved === undefined) {
    return null;
  }
  const { queries, hasPoint } = await loadQueries(deps, release, [resolved.componentResultId]);
  const [start, end] = [pointId(lifespanEventId, 'start'), pointId(lifespanEventId, 'end')];
  if (!hasPoint(start) || !hasPoint(end)) {
    return null;
  }
  return livedWordsOf(toNumrangeBounds(queries.difference(start, end)));
}

/** One person, entity, or polity page of a release, or a `not_found` for a life that is not in it. */
export async function getPerson(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<Person> {
  const [entity, contents, lives, undated, paths] = await Promise.all([
    getEntity(deps, release, id),
    getContents(deps, release, id, { order: 'time', path: undefined }),
    releasedLives(deps, release),
    undatedEventsOf(deps, release, id),
    deps.repos.content.releasedPaths(release),
  ]);
  const { entities, participations } = lives;
  const record = entities.find((candidate) => candidate.id === id);
  if (record === undefined) {
    throw new AppError('not_found', 'That life is not in this release.');
  }
  const names = entityNamesV1Schema.safeParse(entity.entity.names);
  // Only a person has the name parts of the Arabic naming schema.
  const personNames = names.success && entity.entity.type === 'person' ? names.data : null;

  const steps = readingOrder(contents);
  const lifespanRules = await deps.repos.content.dateRules(release, [entity.lifespan.id]);
  const [bornSources, diedSources] = await Promise.all([
    dateSources(deps, release, dateRulesOf(lifespanRules, entity.lifespan.id, 'start')),
    dateSources(deps, release, dateRulesOf(lifespanRules, entity.lifespan.id, 'end')),
  ]);
  const glance = lifeAtAGlance({
    wordings: {
      born: dateWordingsOf(lifespanRules, entity.lifespan.id, 'start'),
      died: dateWordingsOf(lifespanRules, entity.lifespan.id, 'end'),
    },
    sources: { born: bornSources, died: diedSources },
    born: entity.lifespan.timing.start,
    died: entity.lifespan.timing.end,
    isOngoing: entity.entity.isOngoing,
    chapters: contents.chapters.map((chapter) => ({
      id: chapter.id,
      title: chapter.title,
      office: chapter.displayClass === 'tenure',
      extent: extentOfTiming(chapter.timing),
    })),
  });

  // The others who took part in the most of this life's events, the most first.
  const own = new Set(steps.map((step) => step.id));
  const shared = new Map<string, Set<string>>();
  for (const row of participations) {
    if (row.entity_id !== id && own.has(row.event_id)) {
      shared.set(row.entity_id, (shared.get(row.entity_id) ?? new Set()).add(row.event_id));
    }
  }
  const sharedMost = entities
    .filter((other) => shared.has(other.id))
    .map((other) => ({ id: other.id, ...namesOf(other), shared: shared.get(other.id)?.size ?? 0 }))
    .sort((a, b) => b.shared - a.shared || compareText(a.name, b.name) || compareText(a.id, b.id))
    .slice(0, SHARED_MOST_SHOWN);

  const takesPartIn = new Set(
    participations.filter((row) => row.entity_id === id).map((row) => row.event_id),
  );
  return {
    release: release.number,
    id,
    type: entity.entity.type,
    ...namesOf(record),
    summary: entity.entity.summary,
    aboutHtml: entity.entity.aboutHtml,
    parts: personNameParts.flatMap((part) => {
      const value = personNames?.[part];
      return value === undefined ? [] : [{ part, value }];
    }),
    alsoKnownAs: [
      ...new Set([
        ...entity.entity.aliases,
        ...(names.success ? [names.data.transliteration, names.data.english] : []),
      ]),
    ].filter((name): name is string => name !== undefined && name !== entity.entity.displayName),
    events: steps.length,
    glance,
    lived: await livedOf(deps, release, entity.lifespan.id, entity.entity.isOngoing),
    chapters: glance.flatMap((row) => {
      if (row.kind !== 'chapter' && row.kind !== 'office') {
        return [];
      }
      const inside = steps.filter((step) => step.chapterId === row.id);
      return [
        {
          id: row.id,
          title: row.title,
          office: row.kind === 'office',
          when: row.when,
          events: inside.length,
          firstEventId: inside[0]?.id ?? null,
        },
      ];
    }),
    sharedMost,
    undated: { total: undated.events.length, named: undated.events.slice(0, UNDATED_NAMED) },
    paths: paths
      .filter(
        (path) =>
          path.perspective_entity_id === id ||
          path.items.some((item) => takesPartIn.has(item.event_id)),
      )
      .map((path) => ({ id: path.path_id, title: path.title, steps: path.items.length }))
      .sort((a, b) => compareText(a.title, b.title) || compareText(a.id, b.id)),
    sources: distinctSources([...entity.sources, ...bornSources, ...diedSources]),
  };
}
