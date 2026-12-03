import 'server-only';

import type { EntityRecord } from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { labelYears } from '@/shared/calendar';
import type { AxisWindow } from '@/shared/calendar';
import { compareText, fillTemplate } from '@/shared/helpers';
import { MAX_SELECTED_ENTITIES, comparisonModeSchema, hrefs } from '@/shared/model';
import type { ContinueIndex, EntityType } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { PublicDeps } from './deps';
import { namesOf } from './views';

/** The lives shown under each tab of "Start with a life". */
export const HOME_LIVES_PER_TAB = 8;

type HonorificForms = NonNullable<ContinueIndex['lives'][string]['honorific']>;

/** A card of "Start with a life". */
export interface HomeLife {
  readonly id: string;
  readonly name: string;
  readonly arabic: string | undefined;
  readonly honorific: HonorificForms | undefined;
  readonly summary: string | null;
  /** The events to read in the life: those it takes part in, apart from its chapters and its own lifespan (the count of its contents). */
  readonly events: number;
  /** The years of the life in both calendars, or `null` when the release has no date for it. */
  readonly lifespan: { readonly ah: string; readonly ce: string } | null;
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

const TAB_ORDER: readonly EntityType[] = ['person', 'polity', 'group'];

/** The years of a life: "570 CE – 632 CE", "b. 570 CE", or nothing when no date is known. */
function lifespanOf(
  start: AxisWindow | undefined,
  end: AxisWindow | undefined,
  isOngoing: boolean,
): HomeLife['lifespan'] {
  const label = (calendar: 'ce' | 'hijri') => ({
    start: start === undefined ? null : labelYears(start, calendar),
    end: end === undefined || isOngoing ? null : labelYears(end, calendar),
  });
  const words = strings.home.start.lifespan;
  const compose = ({ start: from, end: to }: { start: string | null; end: string | null }) => {
    if (from !== null && to !== null) {
      return fillTemplate(words.range, { start: from, end: to });
    }
    if (from !== null) {
      return fillTemplate(isOngoing ? words.since : words.born, { start: from });
    }
    return to === null ? null : fillTemplate(words.died, { end: to });
  };
  const ce = label('ce');
  const ah = label('hijri');
  const composedCe = compose(ce);
  if (composedCe === null) {
    return null;
  }
  // A date before 1 AH has no Hijri form. Then the Hijri slot shows the CE years, which
  // is every date the release has, rather than a label with a side missing.
  const hasAllAh = (ce.start === null || ah.start !== null) && (ce.end === null || ah.end !== null);
  return { ce: composedCe, ah: (hasAllAh ? compose(ah) : null) ?? composedCe };
}

/**
 * The home page's data for one release (plan 9.5 has no route for it; the page reads it
 * directly): the lives to start with (those with the most events first), the featured weaves,
 * and the author's reading paths. A release with no lives, weaves, or paths gives empty lists.
 */
export async function getHome(deps: PublicDeps, release: PublishedRelease): Promise<Home> {
  const { content, timing } = deps.repos;
  const [entities, paths, featured, phaseIds, tenureIds] = await Promise.all([
    content.releasedEntities(release),
    content.releasedPaths(release),
    content.featuredComparisons(release),
    content.eventIdsOfClass(release, 'phase'),
    content.eventIdsOfClass(release, 'tenure'),
  ]);
  const participations = await content.participations(
    release,
    entities.map((entity) => entity.id),
  );
  // The count is the life's contents (`getContents`): its chapters and its own lifespan are not events to read.
  const chapterIds = new Set([...phaseIds, ...tenureIds]);
  const lifespanEventOf = new Map(entities.map((entity) => [entity.id, entity.lifespan_event_id]));
  const eventsOf = new Map<string, Set<string>>();
  for (const row of participations) {
    if (!chapterIds.has(row.event_id) && row.event_id !== lifespanEventOf.get(row.entity_id)) {
      eventsOf.set(row.entity_id, (eventsOf.get(row.entity_id) ?? new Set()).add(row.event_id));
    }
  }
  const counts = (entity: EntityRecord) => eventsOf.get(entity.id)?.size ?? 0;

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
    entities: byType(type).slice(0, HOME_LIVES_PER_TAB),
  })).filter((tab) => tab.entities.length > 0);

  const resolved = await timing.resolved(
    release,
    shown.flatMap((tab) => tab.entities.map((entity) => entity.lifespan_event_id)),
  );
  const tabs = shown.map(({ type, entities: chosen }) => ({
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

  const typeOf = new Map(entities.map((entity) => [entity.id, entity.entity_type]));
  const weaves = featured.map((comparison): HomeWeave => {
    const linked = comparison.entity_ids.slice(0, MAX_SELECTED_ENTITIES);
    const mode = comparisonModeSchema.catch('lanes').parse(comparison.mode);
    return {
      id: comparison.featured_comparison_id,
      title: comparison.title,
      href: hrefs.comparison(release.number, { entities: linked, mode }),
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
        entities.map((entity) => [entity.id, { ...namesOf(entity), total: counts(entity) }]),
      ),
      paths: Object.fromEntries(
        paths.map((path) => [path.path_id, { title: path.title, total: path.items.length }]),
      ),
    },
  };
}
