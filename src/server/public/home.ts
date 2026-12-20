import 'server-only';

import type { EntityRecord, ReleasedParticipation } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { DateWords } from '@/shared/calendar';
import { compareText } from '@/shared/helpers';
import {
  MAX_SELECTED_ENTITIES,
  comparisonModeSchema,
  datesSettingOf,
  displayCalendarSchema,
  hrefs,
  weaveHref,
} from '@/shared/model';
import type { ContinueIndex, EntityType, NumrangeBounds } from '@/shared/model';

import type { PublicDeps } from './deps';
import { lifespanOf, namesOf } from './views';

/** The lives shown under each tab of "Start reading". */
export const HOME_LIVES_PER_TAB = 8;

type HonorificForms = NonNullable<ContinueIndex['lives'][string]['honorific']>;

/** A card of "Start reading". */
export interface HomeLife {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: HonorificForms | undefined;
  /** With `honorificKey` and `avatarKey`, picks the life's avatar. */
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  readonly summary: string | null;
  /** The events to read in the life: those it takes part in, apart from its chapters and its own lifespan (the count of its contents). */
  readonly events: number;
  /** The years of the life in both calendars, or `null` when the release has no date for it. */
  readonly lifespan: DateWords | null;
}

export interface HomeTab {
  readonly type: EntityType;
  readonly lives: readonly HomeLife[];
}

/** A featured weave: where it opens, and how many lives or polities it holds. */
export interface HomeWeave {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly count: number;
  readonly kind: 'lives' | 'polities';
}

export interface HomePath {
  readonly id: string;
  readonly title: string;
  readonly href: string;
  readonly events: number;
}

/**
 * What the home page shows of one release (W1, M1). It holds no reader data, so it is the same
 * for every reader and is cached per release.
 */
export interface Home {
  readonly release: number;
  /** The kinds of life that have any, in the order of the tabs. */
  readonly tabs: readonly HomeTab[];
  readonly weaves: readonly HomeWeave[];
  readonly paths: readonly HomePath[];
  /** Every life and path of the release, for "Continue reading" to find saved progress in. */
  readonly index: ContinueIndex;
}

/** The `from`/`to` of a stored view window: the weave opens scrolled to it. */
function windowOf(window: NumrangeBounds | null): { from?: string; to?: string } {
  const { lower, upper } = window ?? { lower: null, upper: null };
  return {
    ...(lower === null ? {} : { from: lower }),
    ...(upper === null ? {} : { to: upper }),
  };
}

const TAB_ORDER: readonly EntityType[] = ['person', 'polity', 'group'];

/**
 * How many events each life has to read: those it takes part in, apart from its chapters, the
 * periods of history and its own lifespan (the count of its contents, `getContents`).
 */
export function eventCountsOf(
  entities: readonly EntityRecord[],
  participations: readonly ReleasedParticipation[],
  headingIds: ReadonlySet<string>,
): (entity: EntityRecord) => number {
  const lifespanEventOf = new Map(entities.map((entity) => [entity.id, entity.lifespan_event_id]));
  const eventsOf = new Map<string, Set<string>>();
  for (const row of participations) {
    if (!headingIds.has(row.event_id) && row.event_id !== lifespanEventOf.get(row.entity_id)) {
      eventsOf.set(row.entity_id, (eventsOf.get(row.entity_id) ?? new Set()).add(row.event_id));
    }
  }
  return (entity) => eventsOf.get(entity.id)?.size ?? 0;
}

/**
 * The lives as cards, a tab for each kind that has any, in the order of the tabs and with the
 * most events first, then by name. `perTab` keeps the first few of each kind.
 */
export async function lifeTabs(
  deps: PublicDeps,
  release: PublishedRelease,
  entities: readonly EntityRecord[],
  counts: (entity: EntityRecord) => number,
  perTab: number,
): Promise<HomeTab[]> {
  const byType = (type: EntityType) =>
    entities
      .filter((entity) => entity.entity_type === type)
      .sort(
        (a, b) =>
          counts(b) - counts(a) ||
          compareText(a.version.display_name, b.version.display_name) ||
          compareText(a.id, b.id),
      );
  const shown = TAB_ORDER.map((type) => ({
    type,
    entities: byType(type).slice(0, perTab),
  })).filter((tab) => tab.entities.length > 0);

  const resolved = await deps.repos.timing.resolved(
    release,
    shown.flatMap((tab) => tab.entities.map((entity) => entity.lifespan_event_id)),
  );
  return shown.map(({ type, entities: chosen }) => ({
    type,
    lives: chosen.map((entity): HomeLife => {
      const lifespan = resolved.find((event) => event.eventId === entity.lifespan_event_id);
      return {
        id: entity.id,
        ...namesOf(entity),
        summary: entity.version.summary,
        events: counts(entity),
        lifespan: lifespanOf(lifespan?.start, lifespan?.end, entity.version.is_ongoing),
      };
    }),
  }));
}

/** Every life of the release, and how many events each has to read (`eventCountsOf`). */
export async function releasedLives(deps: PublicDeps, release: PublishedRelease) {
  const { content } = deps.repos;
  const [entities, phaseIds, tenureIds, periodIds] = await Promise.all([
    content.releasedEntities(release),
    content.eventIdsOfClass(release, 'phase'),
    content.eventIdsOfClass(release, 'tenure'),
    content.eventIdsOfClass(release, 'period'),
  ]);
  const participations = await content.participations(
    release,
    entities.map((entity) => entity.id),
  );
  return {
    entities,
    participations,
    counts: eventCountsOf(
      entities,
      participations,
      new Set([...phaseIds, ...tenureIds, ...periodIds]),
    ),
  };
}

/**
 * The home page's data for one release (plan 9.5 has no route for it; the page reads it
 * directly): the lives to start with (those with the most events first), the featured weaves,
 * and the author's reading paths. A release with no lives, weaves, or paths gives empty lists.
 */
export async function getHome(deps: PublicDeps, release: PublishedRelease): Promise<Home> {
  const { content } = deps.repos;
  const [{ entities, counts }, paths, featured] = await Promise.all([
    releasedLives(deps, release),
    content.releasedPaths(release),
    content.featuredComparisons(release),
  ]);
  const tabs = await lifeTabs(deps, release, entities, counts, HOME_LIVES_PER_TAB);

  const typeOf = new Map(entities.map((entity) => [entity.id, entity.entity_type]));
  const weaves = featured.map((comparison): HomeWeave => {
    const linked = comparison.entity_ids.slice(0, MAX_SELECTED_ENTITIES);
    const mode = comparisonModeSchema.catch('lanes').parse(comparison.mode);
    return {
      id: comparison.featured_comparison_id,
      title: comparison.title,
      href: weaveHref(release.number, {
        entities: linked,
        mode,
        ...windowOf(comparison.view_window),
        // The calendars the author listed come along, unless they are the default pair.
        dates: datesSettingOf(
          displayCalendarSchema.array().catch([]).parse(comparison.display_calendars),
        ),
      }),
      count: linked.length,
      kind: linked.every((id) => typeOf.get(id) === 'polity') ? 'polities' : 'lives',
    };
  });

  const readingPaths = paths
    .map((path) => ({
      id: path.path_id,
      title: path.title,
      href: hrefs.path(release.number, path.path_id),
      events: path.items.length,
    }))
    .sort((a, b) => compareText(a.title, b.title) || compareText(a.id, b.id));

  return {
    release: release.number,
    tabs,
    weaves: weaves.sort((a, b) => compareText(a.title, b.title) || compareText(a.id, b.id)),
    paths: readingPaths,
    index: {
      lives: Object.fromEntries(
        entities.map((entity) => {
          const { name, arabic, honorific } = namesOf(entity);
          return [entity.id, { name, arabic, honorific, total: counts(entity) }];
        }),
      ),
      paths: Object.fromEntries(
        paths.map((path) => [path.path_id, { title: path.title, total: path.items.length }]),
      ),
    },
  };
}
