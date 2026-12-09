import 'server-only';

import type { Manifest } from '@/server/release/manifest';
import { searchDocuments } from '@/server/release/search';
import type {
  CitedSource,
  CollectionNames,
  EntityParticipation,
  EntityRecord,
  EventDetail,
  EventSummary,
  Narrative,
  ParticipantCount,
  ParticipantFilters,
  PlaceRecord,
  PublicContentRepo,
  ReleasedAttachment,
  ReleasedDateRule,
  ReleasedFeaturedComparison,
  ReleasedParticipation,
  ReleasedPassage,
  ReleasedPassageLink,
  ReleasedPath,
  RoleRecord,
  SourceRecord,
} from '@/server/repo/public-content';
import { SEARCH_GROUPS } from '@/shared/editor';
import { compareText } from '@/shared/helpers';
import type { Json } from '@/shared/types';

/**
 * The content of the author's preview (M70): `PublicContentRepo` answered from the manifest of a
 * plan instead of from `release_items`. A plan's manifest is what a release would pin, so each
 * method has the meaning of the read it stands for in `src/server/repo/public-content.ts`, which
 * names the SQL function or query (`tw_released_*`, migration M32, M37, M53) that its comment
 * here follows. Pins are the manifest's revisions; its items are the only ones that exist.
 *
 * Nothing here is cached or written: it holds the manifest and answers from it.
 */

/** The most documents one search keeps, as `SEARCH_FETCH_LIMIT` of the repository. */
const SEARCH_FETCH_LIMIT = 300;

/** The rules that carry a date: an occurrence date, and the date of one endpoint. */
const DATE_RULE_KINDS = ['occurrence_window', 'endpoint_window'];

const pinned = <T extends { readonly row: { readonly id: string } }>(
  entries: readonly T[],
): ReadonlyMap<string, T> => new Map(entries.map((entry) => [entry.row.id, entry]));

const byText =
  <T>(key: (item: T) => string) =>
  (a: T, b: T) =>
    compareText(key(a), key(b));

export function createPreviewContent(
  manifest: Manifest,
  roles: ReadonlyMap<string, RoleRecord>,
): PublicContentRepo {
  const entities = pinned(manifest.entities);
  const events = pinned(manifest.events);
  const places = new Map(manifest.places.map(({ row, version }) => [row.id, version]));
  const sources = new Map(manifest.sources.map(({ row, version }) => [row.id, version]));
  const passages = pinned(manifest.passages);
  const paths = pinned(manifest.readingPaths);
  const participations = manifest.participations.map(({ version }) => version);
  /**
   * What a text refers to, as the plan derived it from the text itself. A release reads the same
   * from the `*_refs` column its revision was saved with, which the save derived the same way;
   * the plan's own is used so a preview never depends on a column that is stale or empty.
   */
  const derivedRefs = new Map(
    manifest.texts.map(({ owner, where, derived }) => [
      `${owner.type}:${owner.id}:${where}`,
      { ...derived.refs },
    ]),
  );
  const refsOf = (type: string, id: string, where: string, stored: Json): Json =>
    derivedRefs.get(`${type}:${id}:${where}`) ?? stored;
  const documents = (() => {
    let all: ReturnType<typeof searchDocuments> | undefined;
    return () => (all ??= searchDocuments(manifest));
  })();

  const entityRecord = (id: string): EntityRecord | null => {
    const entry = entities.get(id);
    if (entry === undefined) {
      return null;
    }
    const { row, version } = entry;
    return {
      id: row.id,
      slug: row.slug,
      entity_type: row.entity_type,
      lifespan_event_id: row.lifespan_event_id,
      version: {
        revision: version.revision,
        display_name: version.display_name,
        names: version.names,
        aliases: version.aliases,
        summary: version.summary,
        about: version.about,
        about_schema_version: version.about_schema_version,
        about_refs: refsOf('entity', row.id, 'about', version.about_refs),
        is_ongoing: version.is_ongoing,
        honorific_key: version.honorific_key,
        avatar_key: version.avatar_key,
      },
    };
  };
  const entityRecords = (ids: Iterable<string>): EntityRecord[] =>
    [...new Set(ids)].flatMap((id) => entityRecord(id) ?? []);

  const eventSummary = (id: string): EventSummary[] => {
    const version = events.get(id)?.version;
    return version === undefined
      ? []
      : [
          {
            event_id: version.event_id,
            revision: version.revision,
            title: version.title,
            kind: version.kind,
            display_class: version.display_class,
          },
        ];
  };

  const pathOf = ({ version, items }: (typeof manifest.readingPaths)[number]): ReleasedPath => ({
    path_id: version.path_id,
    title: version.title,
    summary: version.summary,
    perspective_entity_id: version.perspective_entity_id,
    items: [...items]
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        item_id: item.item_id,
        position: item.position,
        event_id: item.event_id,
        endpoint: item.endpoint,
        perspective_entity_id: item.perspective_entity_id,
        narrative: item.narrative,
        narrative_schema_version: item.narrative_schema_version,
        narrative_refs: refsOf(
          'reading_path',
          version.path_id,
          `note of step ${String(item.position + 1)}`,
          item.narrative_refs,
        ),
      })),
  });
  const releasedPaths = (): ReleasedPath[] =>
    [...manifest.readingPaths].sort(byText(({ row }) => row.id)).map(pathOf);

  const released = (version: (typeof participations)[number]): ReleasedParticipation => ({
    participation_id: version.participation_id,
    revision: version.revision,
    entity_id: version.entity_id,
    event_id: version.event_id,
    role_key: version.role_key,
    role_label: version.role_label,
    headline: version.headline,
    editorial_order: version.editorial_order,
  });

  /** The order of the participants and their pages: editorial order, entity id, participation id. */
  const inPageOrder = (
    a: (typeof participations)[number],
    b: (typeof participations)[number],
  ): number =>
    a.editorial_order - b.editorial_order ||
    compareText(a.entity_id, b.entity_id) ||
    compareText(a.participation_id, b.participation_id);

  /** What `tw_released_participants` keeps: one role, and names or roles that contain the text. */
  const keeps = (
    version: (typeof participations)[number],
    filters: ParticipantFilters | undefined,
  ): boolean => {
    if (filters?.role !== undefined && version.role_key !== filters.role) {
      return false;
    }
    if (filters?.query === undefined) {
      return true;
    }
    const names = entities.get(version.entity_id)?.version.name_search ?? '';
    const labels = [version.role_label, roles.get(version.role_key)?.label]
      .filter((label) => label !== null && label !== undefined)
      .join(' ')
      .toLowerCase();
    return names.includes(filters.query) || labels.includes(filters.query);
  };

  const passageOf = ({ row, version }: (typeof manifest.passages)[number]): ReleasedPassage => ({
    passage_id: version.passage_id,
    revision: version.revision,
    slug: row.slug,
    kind: version.kind,
    surah: version.surah,
    first_ayah: version.first_ayah,
    last_ayah: version.last_ayah,
    collection_key: version.collection_key,
    hadith_number: version.hadith_number,
    arabic: version.arabic,
    transliteration: version.transliteration,
    translation: version.translation,
    source_id: version.source_id,
    era_key: version.era_key,
  });

  const sourceRecord = (id: string): SourceRecord[] => {
    const version = sources.get(id);
    return version === undefined
      ? []
      : [
          {
            source_id: version.source_id,
            kind: version.kind,
            title: version.title,
            author: version.author,
            locator: version.locator,
            asset_id: version.asset_id,
            url: version.url,
            note: version.note,
          },
        ];
  };

  return {
    // The identity rows of the entities the plan holds among `ids`.
    entityIdentities: (_release, ids) =>
      Promise.resolve(
        entityRecords(ids).map(({ id, slug, entity_type, lifespan_event_id }) => ({
          id,
          slug,
          entity_type,
          lifespan_event_id,
        })),
      ),

    lifespanOwners: (_release, eventIds) => {
      const lifespans = new Set(eventIds);
      return Promise.resolve(
        entityRecords(
          manifest.entities
            .filter(({ row }) => lifespans.has(row.lifespan_event_id))
            .map(({ row }) => row.id),
        ),
      );
    },

    entities: (_release, ids) => Promise.resolve(entityRecords(ids)),

    releasedEntities: () => Promise.resolve(entityRecords(entities.keys())),

    // The words are matched as `searchDocuments` of the repository matches them: documents with
    // every word in a name first, then with every word in a name or the text, `label` order.
    searchDocuments: (_release, words) => {
      if (words.length === 0) {
        return Promise.resolve([]);
      }
      const inGroups = documents().filter((document) =>
        SEARCH_GROUPS.some((group) => group === document.target_type),
      );
      const ordered = (found: typeof inGroups) =>
        [...found]
          .sort(byText((document) => `${document.label}\u0000${document.target_id}`))
          .slice(0, SEARCH_FETCH_LIMIT);
      const named = ordered(
        inGroups.filter((document) => words.every((word) => document.name_search.includes(word))),
      );
      const texted = ordered(
        inGroups.filter((document) =>
          words.every(
            (word) =>
              document.name_search.includes(word) || (document.body_search ?? '').includes(word),
          ),
        ),
      );
      const seen = new Set<string>();
      return Promise.resolve(
        [...named, ...texted].flatMap((document) => {
          const type = SEARCH_GROUPS.find((group) => group === document.target_type);
          const key = `${document.target_type}:${document.target_id}`;
          if (type === undefined || seen.has(key)) {
            return [];
          }
          seen.add(key);
          return [
            {
              type,
              id: document.target_id,
              label: document.label,
              nameSearch: document.name_search,
              bodySearch: document.body_search ?? '',
            },
          ];
        }),
      );
    },

    eventSummaries: (_release, ids) => Promise.resolve([...new Set(ids)].flatMap(eventSummary)),

    eventDetail: (_release, id): Promise<EventDetail | null> => {
      const entry = events.get(id);
      if (entry === undefined) {
        return Promise.resolve(null);
      }
      const { row, version } = entry;
      return Promise.resolve({
        event_id: version.event_id,
        revision: version.revision,
        title: version.title,
        title_ar: version.title_ar,
        summary: version.summary,
        body: version.body,
        body_schema_version: version.body_schema_version,
        body_refs: refsOf('event', id, 'story', version.body_refs),
        kind: version.kind,
        display_class: version.display_class,
        place_id: version.place_id,
        look: version.look,
        slug: row.slug,
      });
    },

    // The plan holds the attachments of each event's current revision, in the author's order.
    eventAttachments: (eventId, revision) =>
      Promise.resolve(
        manifest.eventAssets
          .filter((attached) => attached.event_id === eventId && attached.revision === revision)
          .sort((a, b) => a.ordering - b.ordering || compareText(a.asset_id, b.asset_id))
          .flatMap((attached): ReleasedAttachment[] => {
            const asset = manifest.assets.get(attached.asset_id);
            return asset === null || asset === undefined
              ? []
              : [
                  {
                    asset_id: attached.asset_id,
                    media_type: asset.media_type,
                    caption: attached.caption,
                    classification: attached.classification,
                  },
                ];
          }),
      ),

    eventIdsOfClass: (_release, displayClass) =>
      Promise.resolve(
        manifest.events
          .filter(({ version }) => version.display_class === displayClass)
          .map(({ row }) => row.id)
          .sort(compareText),
      ),

    eventCreation: (ids) =>
      Promise.resolve(
        new Map(
          [...new Set(ids)].flatMap((id) => {
            const row = events.get(id)?.row;
            return row === undefined ? [] : [[id, row.created_at] as const];
          }),
        ),
      ),

    places: (_release, ids): Promise<PlaceRecord[]> =>
      Promise.resolve(
        [...new Set(ids)].flatMap((id) => {
          const version = places.get(id);
          return version === undefined
            ? []
            : [
                {
                  place_id: version.place_id,
                  name: version.name,
                  original_script_name: version.original_script_name,
                  approx_lat: version.approx_lat,
                  approx_lon: version.approx_lon,
                },
              ];
        }),
      ),

    sources: (_release, ids) => Promise.resolve([...new Set(ids)].flatMap(sourceRecord)),

    // The citations of the revision the plan pins, each with the source as the plan holds it.
    sourcesOf: (_release, targets) => {
      const bySource = new Map<string, CitedSource[]>();
      for (const target of targets) {
        for (const link of manifest.sourceLinks) {
          if (link.target.type !== target.type || link.target.id !== target.id) {
            continue;
          }
          const [source] = sourceRecord(link.sourceId);
          if (source !== undefined) {
            const key = `${target.type}:${target.id}`;
            bySource.set(key, [
              ...(bySource.get(key) ?? []),
              { ...source, citation_locator: link.locator },
            ]);
          }
        }
      }
      return Promise.resolve(bySource);
    },

    dateRules: (_release, eventIds) => {
      const wanted = new Set(eventIds);
      return Promise.resolve(
        manifest.rules.flatMap(({ version }): ReleasedDateRule[] =>
          DATE_RULE_KINDS.includes(version.kind) && wanted.has(version.event_a_id)
            ? [
                {
                  rule_id: version.rule_id,
                  revision: version.revision,
                  kind: version.kind,
                  event_a_id: version.event_a_id,
                  event_a_endpoint: version.event_a_endpoint,
                  source_precision: version.source_precision,
                  normalization_state: version.normalization_state,
                  original_text: version.original_text,
                  definition: version.definition,
                },
              ]
            : [],
        ),
      );
    },

    // Roles are not pinned by a release: the live table is read, here when the plan was made.
    roles: (keys) => {
      const wanted = new Set(keys);
      return Promise.resolve(new Map([...roles].filter(([key]) => wanted.has(key))));
    },

    // In the order of `tw_released_participations`: entity, editorial order, event, participation.
    participations: (_release, entityIds, eventId) => {
      const wanted = new Set(entityIds);
      return Promise.resolve(
        participations
          .filter(
            (version) =>
              wanted.has(version.entity_id) &&
              (eventId === undefined || version.event_id === eventId),
          )
          .sort(
            (a, b) =>
              compareText(a.entity_id, b.entity_id) ||
              a.editorial_order - b.editorial_order ||
              compareText(a.event_id, b.event_id) ||
              compareText(a.participation_id, b.participation_id),
          )
          .map((version): EntityParticipation => ({
            ...released(version),
            implied_rules_enabled: version.implied_rules_enabled,
          })),
      );
    },

    // `tw_released_participants`: the filtered list is counted whole, then paged by keyset.
    participants: (_release, eventId, options) => {
      const { exclude, after, limit, filters } = options;
      const all = participations
        .filter(
          (version) =>
            version.event_id === eventId &&
            version.entity_id !== exclude &&
            keeps(version, filters),
        )
        .sort(inPageOrder);
      const rest =
        after === undefined
          ? all
          : all.filter(
              (version) =>
                inPageOrder(version, {
                  ...version,
                  editorial_order: after.editorialOrder,
                  entity_id: after.entityId,
                  participation_id: after.participationId,
                }) > 0,
            );
      return Promise.resolve({ items: rest.slice(0, limit).map(released), total: all.length });
    },

    // `tw_released_participant_counts`: by role and entity type, in that order.
    participantCounts: (_release, eventId, exclude) => {
      const counts = new Map<string, ParticipantCount>();
      for (const version of participations) {
        const type = entities.get(version.entity_id)?.row.entity_type;
        if (version.event_id !== eventId || version.entity_id === exclude || type === undefined) {
          continue;
        }
        const key = `${version.role_key}\u0000${type}`;
        const so = counts.get(key);
        counts.set(key, {
          role_key: version.role_key,
          entity_type: type,
          n: (so?.n ?? 0) + 1,
          first_order: Math.min(
            so?.first_order ?? version.editorial_order,
            version.editorial_order,
          ),
        });
      }
      return Promise.resolve(
        [...counts.values()].sort(
          (a, b) =>
            compareText(a.role_key, b.role_key) || compareText(a.entity_type, b.entity_type),
        ),
      );
    },

    // The entities with a headline or an account in the event, in `tw_released_participants` order.
    participantsWithText: (_release, eventId) =>
      Promise.resolve([
        ...new Set(
          participations
            .filter(
              (version) =>
                version.event_id === eventId &&
                (version.headline !== null || version.narrative !== null),
            )
            .sort(inPageOrder)
            .map((version) => version.entity_id),
        ),
      ]),

    // `tw_released_sub_events`: only authored containment rules count, never what the engine entails.
    subEventIds: (_release, eventId) =>
      Promise.resolve(
        [
          ...new Set(
            manifest.rules.flatMap(({ version }) =>
              version.kind === 'containment' &&
              version.event_b_id === eventId &&
              version.event_a_id !== eventId &&
              events.has(version.event_a_id)
                ? [version.event_a_id]
                : [],
            ),
          ),
        ].sort(compareText),
      ),

    narratives: (_release, participationIds): Promise<Narrative[]> => {
      const wanted = new Set(participationIds);
      return Promise.resolve(
        participations
          .filter((version) => wanted.has(version.participation_id))
          .map((version) => ({
            participation_id: version.participation_id,
            narrative: version.narrative,
            narrative_schema_version: version.narrative_schema_version,
            narrative_refs: refsOf(
              'participation',
              version.participation_id,
              'account',
              version.narrative_refs,
            ),
          })),
      );
    },

    // `tw_released_passages`, in no particular order (the service sorts for the reader).
    releasedPassages: (_release, filter) => {
      if (filter.ids?.length === 0) {
        return Promise.resolve([]);
      }
      return Promise.resolve(
        manifest.passages
          .filter(
            ({ version }) =>
              (filter.ids === undefined || filter.ids.includes(version.passage_id)) &&
              (filter.kind === undefined || version.kind === filter.kind) &&
              (filter.surah === undefined || version.surah === filter.surah) &&
              (filter.collectionKey === undefined ||
                version.collection_key === filter.collectionKey),
          )
          .sort(byText(({ row }) => row.id))
          .map(passageOf),
      );
    },

    passageNote: (passageId, revision) => {
      const version = passages.get(passageId)?.version;
      return Promise.resolve(
        version?.revision !== revision
          ? null
          : {
              note: version.note,
              note_schema_version: version.note_schema_version,
              note_refs: refsOf('passage', passageId, 'note', version.note_refs),
            },
      );
    },

    // `tw_released_passage_links`: the links of the revision each passage is held at.
    passageLinks: (_release, filter) => {
      if (filter.passageIds?.length === 0 || filter.eventIds?.length === 0) {
        return Promise.resolve([]);
      }
      return Promise.resolve(
        manifest.passages
          .flatMap(({ links }) => links)
          .filter(
            (link) =>
              (filter.passageIds === undefined || filter.passageIds.includes(link.passage_id)) &&
              (filter.eventIds === undefined || filter.eventIds.includes(link.event_id)),
          )
          .sort(
            (a, b) =>
              compareText(a.passage_id, b.passage_id) ||
              compareText(a.event_id, b.event_id) ||
              compareText(a.relation, b.relation),
          )
          .map((link): ReleasedPassageLink => ({
            passage_id: link.passage_id,
            event_id: link.event_id,
            relation: link.relation,
            note: link.note,
          })),
      );
    },

    // Only a surah with a passage has a count.
    surahCounts: () => {
      const counts = new Map<number, number>();
      for (const { version } of manifest.passages) {
        if (version.kind === 'quran' && version.surah !== null) {
          counts.set(version.surah, (counts.get(version.surah) ?? 0) + 1);
        }
      }
      return Promise.resolve(counts);
    },

    hadithCollections: (keys): Promise<CollectionNames[]> => {
      const wanted = new Set(keys);
      return Promise.resolve(
        manifest.collections
          .filter((collection) => wanted.has(collection.key))
          .map(({ key, name_en, name_ar }) => ({ key, name_en, name_ar })),
      );
    },

    pathsOfPerspective: (_release, entityId) =>
      Promise.resolve(releasedPaths().filter((path) => path.perspective_entity_id === entityId)),

    releasedPaths: () => Promise.resolve(releasedPaths()),

    releasedPath: (_release, id) => {
      const entry = paths.get(id);
      return Promise.resolve(entry === undefined ? null : pathOf(entry));
    },

    featuredComparisons: () =>
      Promise.resolve(
        manifest.comparisons
          .map(({ version }): ReleasedFeaturedComparison => ({
            featured_comparison_id: version.featured_comparison_id,
            title: version.title,
            entity_ids: version.entity_ids,
            mode: version.mode,
            display_calendars: version.display_calendars,
            view_window: version.view_window,
          }))
          .sort(byText((comparison) => comparison.featured_comparison_id)),
      ),
  };
}
