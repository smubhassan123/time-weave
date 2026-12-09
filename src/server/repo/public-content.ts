import 'server-only';

import { FILTERS_PER_REQUEST, inChunks } from '@/server/helpers/in-chunks';
import { SEARCH_GROUPS } from '@/shared/editor';
import type { SearchDocument } from '@/shared/editor';
import { roleTimingPropertySchema } from '@/shared/model';
import type { NumrangeBounds, RoleTimingProperty } from '@/shared/model';

import type { Db, TableRow } from './db';
import { decodeViewWindow } from './featured-comparisons';
import { listAll, maybeRow, rows } from './outcome';
import { allPinsOf, inPinChunks, orPinned, pinsOf } from './public-pins';
import type { Pins } from './public-pins';
import type { PublishedRelease } from './public-release';

/**
 * What the public API reads of authored content, pinned to one published release (ADR 0004).
 *
 * - Every read starts from the release's pins (`release_items`), and everything after it is
 *   addressed by those (id, revision) pairs. A list or a page over version rows goes through a
 *   read-only function that joins `release_items` (`tw_released_*`, migration M32).
 * - Columns are named. From an identity row only `id`, `slug`, `entity_type`,
 *   `lifespan_event_id` and `owner_entity_id` are read (never `readiness`; `archived_at` and
 *   `redirect_to_*` only by `public-links.ts`, for old links),
 *   and from a participation version no narrative unless a perspective asks for it. A passage's
 *   note is read only for the one passage a page opens. The one table that is not reached through
 *   a pin is `hadith_collections` (names only), which names the collection of a pinned reference.
 * - Nothing here writes.
 */

const ENTITY_IDENTITY = 'id, slug, entity_type, lifespan_event_id';
const ENTITY_VERSION =
  'entity_id, revision, display_name, names, aliases, summary, about, about_schema_version, about_refs, is_ongoing, honorific_key, avatar_key';
const EVENT_IDENTITY = 'id, slug';
const EVENT_SUMMARY = 'event_id, revision, title, kind, display_class';
const EVENT_DETAIL =
  'event_id, revision, title, title_ar, summary, body, body_schema_version, body_refs, kind, display_class, place_id, look';
const PLACE = 'place_id, revision, name, original_script_name, approx_lat, approx_lon';
const SOURCE = 'source_id, revision, kind, title, author, locator, asset_id, url, note';
const NARRATIVE = 'participation_id, revision, narrative, narrative_schema_version, narrative_refs';
const PATH_VERSION = 'path_id, revision, title, summary, perspective_entity_id';
const PATH_ITEM =
  'path_id, revision, item_id, position, event_id, endpoint, perspective_entity_id, narrative, narrative_schema_version, narrative_refs';
const FEATURED_VERSION =
  'featured_comparison_id, revision, title, entity_ids, mode, display_calendars, view_window';
const DATE_RULE =
  'rule_id, revision, kind, event_a_id, event_a_endpoint, source_precision, normalization_state, original_text, definition';
/** The rules that carry a date: an occurrence date, and the date of one endpoint. */
const DATE_RULE_KINDS = ['occurrence_window', 'endpoint_window'];

type Row<
  T extends
    | 'entities'
    | 'entity_versions'
    | 'event_versions'
    | 'place_versions'
    | 'source_versions'
    | 'participation_versions'
    | 'passage_versions'
    | 'reading_path_items'
    | 'featured_comparison_versions'
    | 'timing_rule_versions',
> = TableRow<T>;

export type EntityIdentity = Pick<
  Row<'entities'>,
  'id' | 'slug' | 'entity_type' | 'lifespan_event_id'
>;
export type EntityRecord = EntityIdentity & {
  readonly version: Pick<
    Row<'entity_versions'>,
    | 'revision'
    | 'display_name'
    | 'names'
    | 'aliases'
    | 'summary'
    | 'about'
    | 'about_schema_version'
    | 'about_refs'
    | 'is_ongoing'
    | 'honorific_key'
    | 'avatar_key'
  >;
};

export type EventSummary = Pick<
  Row<'event_versions'>,
  'event_id' | 'revision' | 'title' | 'kind' | 'display_class'
>;
export type EventDetail = Pick<
  Row<'event_versions'>,
  | 'event_id'
  | 'revision'
  | 'title'
  | 'title_ar'
  | 'summary'
  | 'body'
  | 'body_schema_version'
  | 'body_refs'
  | 'kind'
  | 'display_class'
  | 'place_id'
  | 'look'
> & { readonly slug: string };

/** A file attached to an event revision a release pins, with what it is. */
export interface ReleasedAttachment {
  readonly asset_id: string;
  readonly media_type: string;
  readonly caption: string | null;
  readonly classification: string | null;
}

export type PlaceRecord = Pick<
  Row<'place_versions'>,
  'place_id' | 'name' | 'original_script_name' | 'approx_lat' | 'approx_lon'
>;
export type SourceRecord = Pick<
  Row<'source_versions'>,
  'source_id' | 'kind' | 'title' | 'author' | 'locator' | 'asset_id' | 'url' | 'note'
>;

/** A source as one record cites it: with where in it the record points, if it says. */
export type CitedSource = SourceRecord & { readonly citation_locator: string | null };

/**
 * A passage of the release at its pinned revision, without its note (`tw_released_passages`):
 * the reference's columns, the text, and where it is placed. Its events are `ReleasedPassageLink`s.
 */
export type ReleasedPassage = Pick<
  Row<'passage_versions'>,
  | 'passage_id'
  | 'revision'
  | 'kind'
  | 'surah'
  | 'first_ayah'
  | 'last_ayah'
  | 'collection_key'
  | 'hadith_number'
  | 'arabic'
  | 'transliteration'
  | 'translation'
  | 'source_id'
  | 'era_key'
> & { readonly slug: string };

/** What narrows a read of the release's passages: some ids, a kind, a surah, or a hadith collection. */
export interface PassageFilter {
  readonly ids?: readonly string[];
  readonly kind?: 'quran' | 'hadith';
  readonly surah?: number;
  readonly collectionKey?: string;
}

/** An event a pinned passage revision is tied to, how, and the author's note on the link. */
export type ReleasedPassageLink = Pick<
  TableRow<'passage_links'>,
  'passage_id' | 'event_id' | 'relation' | 'note'
>;

/** The note of one pinned passage revision. */
export type PassageNote = Pick<
  Row<'passage_versions'>,
  'note' | 'note_schema_version' | 'note_refs'
>;

/** The names of a hadith collection, as a reference and a page show it. */
export type CollectionNames = Pick<TableRow<'hadith_collections'>, 'key' | 'name_en' | 'name_ar'>;

/** A date rule of the release, at the pinned revision: what its date says beside its bound. */
export type ReleasedDateRule = Pick<
  Row<'timing_rule_versions'>,
  | 'rule_id'
  | 'revision'
  | 'kind'
  | 'event_a_id'
  | 'event_a_endpoint'
  | 'source_precision'
  | 'normalization_state'
  | 'original_text'
  | 'definition'
>;

/** A participation of the release, without its narrative. */
export interface ReleasedParticipation {
  readonly participation_id: string;
  readonly revision: number;
  readonly entity_id: string;
  readonly event_id: string;
  readonly role_key: string;
  readonly role_label: string | null;
  readonly headline: string | null;
  readonly editorial_order: number;
}

/** A participation read by its entity, which also says whether its role's implied rule applies (plan 2.4). */
export interface EntityParticipation extends ReleasedParticipation {
  readonly implied_rules_enabled: boolean;
}

export type Narrative = Pick<
  Row<'participation_versions'>,
  'participation_id' | 'narrative' | 'narrative_schema_version' | 'narrative_refs'
>;

/** What a source link points at. */
export interface LinkTarget {
  readonly type: 'entity' | 'event' | 'participation' | 'timing_rule';
  readonly id: string;
  readonly revision: number;
}

export interface ReleasedPath {
  readonly path_id: string;
  readonly title: string;
  readonly summary: string | null;
  readonly perspective_entity_id: string | null;
  readonly items: readonly Pick<
    Row<'reading_path_items'>,
    | 'item_id'
    | 'position'
    | 'event_id'
    | 'endpoint'
    | 'perspective_entity_id'
    | 'narrative'
    | 'narrative_schema_version'
    | 'narrative_refs'
  >[];
}

/** A comparison the author features: its lives in lane order, and how they are laid out. */
export type ReleasedFeaturedComparison = Pick<
  Row<'featured_comparison_versions'>,
  'featured_comparison_id' | 'title' | 'entity_ids' | 'mode' | 'display_calendars'
> & {
  /** Where the weave opens: `null` lets the app choose. */
  readonly view_window: NumrangeBounds | null;
};

export interface ParticipantsPage {
  readonly items: readonly ReleasedParticipation[];
  /** Every participation of the event that passes the filters (and is not the excluded entity's), whatever the page. */
  readonly total: number;
}

/** What a participants page is asked to keep: one role, and names or roles that contain a text. */
export interface ParticipantFilters {
  readonly role?: string;
  /** Already normalized the way `name_search` is (`searchTextOf`). */
  readonly query?: string;
}

/** How many participations an event has in one role, of one entity type, and where the first is. */
export interface ParticipantCount {
  readonly role_key: string;
  readonly entity_type: string;
  readonly n: number;
  readonly first_order: number;
}

/** A role as the pages show it: its label and the timing property its implied rule carries. */
export interface RoleRecord {
  readonly label: string;
  readonly timingProperty: RoleTimingProperty;
}

/** Where the next page of participants starts: just after this one. */
export interface ParticipantPosition {
  readonly editorialOrder: number;
  readonly entityId: string;
  readonly participationId: string;
}

const at = (table: string, operation: string) => ({ table, operation });

/**
 * The most search documents one query reads, once through names and once through names or text.
 * A word that half the release contains finds more than this, so only the first of them, by
 * label, are ranked.
 */
const SEARCH_FETCH_LIMIT = 300;

export function createPublicContentRepo(db: Db) {
  const identitiesOf = (pins: Pins) =>
    inPinChunks(pins, async (chunk) =>
      rows(
        await db
          .from('entities')
          .select(ENTITY_IDENTITY)
          .in(
            'id',
            chunk.map(([id]) => id),
          )
          .limit(chunk.length),
        at('entities', 'entityIdentities'),
      ),
    );

  const entityRecords = async (pins: Pins): Promise<EntityRecord[]> => {
    const identities = await identitiesOf(pins);
    const versions = await inPinChunks(pins, async (chunk) =>
      rows(
        await db
          .from('entity_versions')
          .select(ENTITY_VERSION)
          .or(orPinned('entity_id', chunk))
          .limit(chunk.length),
        at('entity_versions', 'entities'),
      ),
    );
    const byId = new Map(versions.map((version) => [version.entity_id, version]));
    return identities.flatMap((identity) => {
      const version = byId.get(identity.id);
      return version === undefined ? [] : [{ ...identity, version }];
    });
  };

  /** The pinned versions of reading paths (of one perspective when given), each with its items. */
  const pathsOf = async (pins: Pins, perspectiveEntityId?: string): Promise<ReleasedPath[]> => {
    const versions = await inPinChunks(pins, async (chunk) => {
      const query = db
        .from('reading_path_versions')
        .select(PATH_VERSION)
        .or(orPinned('path_id', chunk));
      return rows(
        await (
          perspectiveEntityId === undefined
            ? query
            : query.eq('perspective_entity_id', perspectiveEntityId)
        ).limit(chunk.length),
        at('reading_path_versions', 'paths'),
      );
    });
    const paths: ReleasedPath[] = [];
    for (const version of versions.sort((a, b) => (a.path_id < b.path_id ? -1 : 1))) {
      const items = await listAll(
        () =>
          db
            .from('reading_path_items')
            .select(PATH_ITEM)
            .eq('path_id', version.path_id)
            .eq('revision', version.revision)
            .order('position'),
        at('reading_path_items', 'paths'),
      );
      paths.push({
        path_id: version.path_id,
        title: version.title,
        summary: version.summary,
        perspective_entity_id: version.perspective_entity_id,
        items,
      });
    }
    return paths;
  };

  const sources = async (
    release: PublishedRelease,
    ids: readonly string[],
  ): Promise<SourceRecord[]> => {
    const pins = await pinsOf(db, release, 'source', ids);
    return inPinChunks(pins, async (chunk) =>
      rows(
        await db
          .from('source_versions')
          .select(SOURCE)
          .or(orPinned('source_id', chunk))
          .limit(chunk.length),
        at('source_versions', 'sources'),
      ),
    );
  };

  return {
    /** The identity rows of the pinned entities among `ids`. */
    async entityIdentities(release: PublishedRelease, ids: readonly string[]) {
      return identitiesOf(await pinsOf(db, release, 'entity', ids));
    },

    /** The pinned entities whose lifespan event is one of `eventIds`: whose life an end of it is. */
    async lifespanOwners(
      release: PublishedRelease,
      eventIds: readonly string[],
    ): Promise<EntityRecord[]> {
      const owners = await inChunks([...new Set(eventIds)], async (chunk) =>
        rows(
          await db.from('entities').select('id').in('lifespan_event_id', chunk).limit(chunk.length),
          at('entities', 'lifespanOwners'),
        ),
      );
      return entityRecords(
        await pinsOf(
          db,
          release,
          'entity',
          owners.map((owner) => owner.id),
        ),
      );
    },

    /** The pinned entities among `ids`, each with its pinned version. */
    async entities(release: PublishedRelease, ids: readonly string[]): Promise<EntityRecord[]> {
      return entityRecords(await pinsOf(db, release, 'entity', ids));
    },

    /** Every entity of the release, each with its pinned version (the lists of the home page). */
    async releasedEntities(release: PublishedRelease): Promise<EntityRecord[]> {
      return entityRecords(await allPinsOf(db, release, 'entity'));
    },

    /**
     * The search documents of the release (`release_search_documents`, built at publish) that
     * have every one of `words` in their names or their text. A word is letters, digits, and
     * hyphens only (`searchWords`), so it needs no escaping in the pattern. The ones that have
     * every word in a name are read first, so that a word the text of many documents contains
     * cannot push a document named by it out of the limit.
     */
    async searchDocuments(
      release: PublishedRelease,
      words: readonly string[],
    ): Promise<SearchDocument[]> {
      if (words.length === 0) {
        return [];
      }
      const documents = () =>
        db
          .from('release_search_documents')
          .select('target_type, target_id, label, name_search, body_search')
          .eq('release_id', release.id)
          .in('target_type', [...SEARCH_GROUPS]);
      const context = at('release_search_documents', 'searchDocuments');
      const named = rows(
        await words
          .reduce((found, word) => found.ilike('name_search', `%${word}%`), documents())
          .order('label')
          .order('target_id')
          .limit(SEARCH_FETCH_LIMIT),
        context,
      );
      const texted = rows(
        await words
          .reduce(
            (found, word) => found.or(`name_search.ilike.%${word}%,body_search.ilike.%${word}%`),
            documents(),
          )
          .order('label')
          .order('target_id')
          .limit(SEARCH_FETCH_LIMIT),
        context,
      );
      const seen = new Set<string>();
      return [...named, ...texted].flatMap((document) => {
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
            bodySearch: document.body_search,
          },
        ];
      });
    },

    /** The pinned events among `ids`, as a list shows them (no body). */
    async eventSummaries(
      release: PublishedRelease,
      ids: readonly string[],
    ): Promise<EventSummary[]> {
      const pins = await pinsOf(db, release, 'event', ids);
      return inPinChunks(pins, async (chunk) =>
        rows(
          await db
            .from('event_versions')
            .select(EVENT_SUMMARY)
            .or(orPinned('event_id', chunk))
            .limit(chunk.length),
          at('event_versions', 'eventSummaries'),
        ),
      );
    },

    /** One pinned event with its body, or `null` when the release does not pin it. */
    async eventDetail(release: PublishedRelease, id: string): Promise<EventDetail | null> {
      const pins = await pinsOf(db, release, 'event', [id]);
      const revision = pins.get(id);
      if (revision === undefined) {
        return null;
      }
      const [version] = rows(
        await db
          .from('event_versions')
          .select(EVENT_DETAIL)
          .eq('event_id', id)
          .eq('revision', revision)
          .limit(1),
        at('event_versions', 'eventDetail'),
      );
      const [identity] = rows(
        await db.from('events').select(EVENT_IDENTITY).eq('id', id).limit(1),
        at('events', 'eventDetail'),
      );
      return version === undefined || identity === undefined
        ? null
        : { ...version, slug: identity.slug };
    },

    /**
     * The files attached to one pinned revision of an event, in the author's order. A verified
     * upload is the only thing that can be attached (the database refuses anything else).
     */
    async eventAttachments(eventId: string, revision: number): Promise<ReleasedAttachment[]> {
      const attached = rows(
        await db
          .from('event_assets')
          .select('asset_id, caption, classification, ordering')
          .eq('event_id', eventId)
          .eq('revision', revision)
          .order('ordering')
          .order('asset_id'),
        at('event_assets', 'eventAttachments'),
      );
      const types = new Map(
        (
          await inChunks(
            attached.map((row) => row.asset_id),
            async (chunk) =>
              rows(
                await db.from('assets').select('id, media_type').in('id', chunk),
                at('assets', 'eventAttachments'),
              ),
          )
        ).map((asset) => [asset.id, asset.media_type]),
      );
      return attached.flatMap((row) => {
        const mediaType = types.get(row.asset_id);
        return mediaType === undefined
          ? []
          : [
              {
                asset_id: row.asset_id,
                media_type: mediaType,
                caption: row.caption,
                classification: row.classification,
              },
            ];
      });
    },

    /** The ids of the release's events of one display class (the period bands). */
    async eventIdsOfClass(release: PublishedRelease, displayClass: string): Promise<string[]> {
      const found = await listAll(
        () =>
          db
            .rpc('tw_released_events', { p_release_id: release.id, p_display_class: displayClass })
            .order('event_id'),
        at('release_items', 'eventIdsOfClass'),
      );
      return found.map((event) => event.event_id);
    },

    /**
     * When each event was first created (`events.created_at`, UTC text that sorts as time), the
     * order an import's file keeps. The events are ones a release read already named, so there
     * is no pin to look up.
     */
    async eventCreation(ids: readonly string[]): Promise<Map<string, string>> {
      const found = await inChunks([...new Set(ids)], async (chunk) =>
        rows(
          await db.from('events').select('id, created_at').in('id', chunk).limit(chunk.length),
          at('events', 'eventCreation'),
        ),
      );
      return new Map(found.map((event) => [event.id, event.created_at]));
    },

    async places(release: PublishedRelease, ids: readonly string[]): Promise<PlaceRecord[]> {
      const pins = await pinsOf(db, release, 'place', ids);
      return inPinChunks(pins, async (chunk) =>
        rows(
          await db
            .from('place_versions')
            .select(PLACE)
            .or(orPinned('place_id', chunk))
            .limit(chunk.length),
          at('place_versions', 'places'),
        ),
      );
    },

    sources,

    /** The sources linked to each target (at the target's pinned revision), by `type:id`. */
    async sourcesOf(
      release: PublishedRelease,
      targets: readonly LinkTarget[],
    ): Promise<Map<string, CitedSource[]>> {
      const links = await inChunks(
        [...targets],
        async (chunk) =>
          rows(
            await db
              .from('source_links')
              .select('source_id, target_type, target_id, locator')
              .or(
                chunk
                  .map(
                    (target) =>
                      `and(target_type.eq.${target.type},target_id.eq.${target.id},target_revision.eq.${String(target.revision)})`,
                  )
                  .join(','),
              )
              .limit(1000),
            at('source_links', 'sourcesOf'),
          ),
        FILTERS_PER_REQUEST,
      );
      const released = new Map(
        (
          await sources(
            release,
            links.map((link) => link.source_id),
          )
        ).map((source) => [source.source_id, source]),
      );
      const bySource = new Map<string, CitedSource[]>();
      for (const link of links) {
        const source = released.get(link.source_id);
        if (source !== undefined) {
          const key = `${link.target_type}:${link.target_id}`;
          bySource.set(key, [
            ...(bySource.get(key) ?? []),
            { ...source, citation_locator: link.locator },
          ]);
        }
      }
      return bySource;
    },

    /**
     * The date rules (an occurrence date or the date of one endpoint) of these events, at the
     * revisions the release pins. A rule's id is not known beforehand, so the rules that name
     * the events are found first by id alone, and only their pinned revisions are read.
     */
    async dateRules(
      release: PublishedRelease,
      eventIds: readonly string[],
    ): Promise<ReleasedDateRule[]> {
      const wanted = new Set(eventIds);
      const named = await inChunks([...wanted], async (chunk) =>
        listAll(
          () =>
            db
              .from('timing_rule_versions')
              .select('rule_id, revision')
              .in('kind', DATE_RULE_KINDS)
              .in('event_a_id', chunk)
              .order('rule_id')
              .order('revision'),
          at('timing_rule_versions', 'dateRuleIds'),
        ),
      );
      const pins = await pinsOf(
        db,
        release,
        'timing_rule',
        named.map((version) => version.rule_id),
      );
      const found = await inPinChunks(pins, async (chunk) =>
        rows(
          await db
            .from('timing_rule_versions')
            .select(DATE_RULE)
            .or(orPinned('rule_id', chunk))
            .limit(chunk.length),
          at('timing_rule_versions', 'dateRules'),
        ),
      );
      return found.filter((rule) => wanted.has(rule.event_a_id));
    },

    /** The roles (built-in and the author's own) by key: each one's label and timing property. */
    async roles(keys: readonly string[]): Promise<Map<string, RoleRecord>> {
      const found = await inChunks([...new Set(keys)], async (chunk) =>
        rows(
          await db
            .from('roles')
            .select('key, label, timing_property')
            .in('key', chunk)
            .limit(chunk.length),
          at('roles', 'roles'),
        ),
      );
      return new Map(
        found.map((role) => [
          role.key,
          {
            label: role.label,
            timingProperty: roleTimingPropertySchema.parse(role.timing_property),
          },
        ]),
      );
    },

    /** Every participation of these entities in the release (all of one event when given). */
    async participations(
      release: PublishedRelease,
      entityIds: readonly string[],
      eventId?: string,
    ): Promise<EntityParticipation[]> {
      if (entityIds.length === 0) {
        return [];
      }
      return listAll(
        () =>
          db
            .rpc('tw_released_participations', {
              p_release_id: release.id,
              p_entity_ids: [...entityIds],
              ...(eventId === undefined ? {} : { p_event_id: eventId }),
            })
            .order('participation_id'),
        at('participation_versions', 'participations'),
      );
    },

    /**
     * A page of an event's participations in (editorial order, entity id, participation id)
     * order, after `after` when given, with the total of the filtered list. `exclude` leaves
     * one entity's out (the perspective's, which is shown first).
     */
    async participants(
      release: PublishedRelease,
      eventId: string,
      options: {
        exclude?: string;
        after?: ParticipantPosition;
        limit: number;
        filters?: ParticipantFilters;
      },
    ): Promise<ParticipantsPage> {
      const { exclude, after, limit, filters } = options;
      const found = rows(
        await db.rpc('tw_released_participants', {
          p_release_id: release.id,
          p_event_id: eventId,
          p_limit: limit,
          ...(exclude === undefined ? {} : { p_exclude_entity_id: exclude }),
          ...(after === undefined
            ? {}
            : {
                p_after_order: after.editorialOrder,
                p_after_entity_id: after.entityId,
                p_after_participation_id: after.participationId,
              }),
          ...(filters?.role === undefined ? {} : { p_role_key: filters.role }),
          ...(filters?.query === undefined ? {} : { p_query: filters.query }),
        }),
        at('participation_versions', 'participants'),
      );
      const [first] = found;
      return {
        items: found.map((found) => ({
          participation_id: found.participation_id,
          revision: found.revision,
          entity_id: found.entity_id,
          event_id: found.event_id,
          role_key: found.role_key,
          role_label: found.role_label,
          headline: found.headline,
          editorial_order: found.editorial_order,
        })),
        total: first === undefined ? 0 : first.total,
      };
    },

    /**
     * The entities that take part in an event with something to read of their own: a headline or
     * an account (reader v2's "Read as"), in the author's order, each once. The accounts are only
     * tested for being there, never read.
     */
    async participantsWithText(release: PublishedRelease, eventId: string): Promise<string[]> {
      const written = await listAll(
        () =>
          db
            .from('participation_versions')
            .select('participation_id, revision, entity_id, editorial_order')
            .eq('event_id', eventId)
            .or('headline.not.is.null,narrative.not.is.null')
            .order('participation_id')
            .order('revision'),
        at('participation_versions', 'participantsWithText'),
      );
      const pins = await pinsOf(
        db,
        release,
        'participation',
        written.map((version) => version.participation_id),
      );
      const pinned = written
        .filter((version) => pins.get(version.participation_id) === version.revision)
        .sort(
          (a, b) =>
            a.editorial_order - b.editorial_order ||
            a.entity_id.localeCompare(b.entity_id) ||
            a.participation_id.localeCompare(b.participation_id),
        );
      return [...new Set(pinned.map((version) => version.entity_id))];
    },

    /** An event's participations by role and entity type, not counting the excluded entity's. */
    async participantCounts(
      release: PublishedRelease,
      eventId: string,
      exclude?: string,
    ): Promise<ParticipantCount[]> {
      return rows(
        await db.rpc('tw_released_participant_counts', {
          p_release_id: release.id,
          p_event_id: eventId,
          ...(exclude === undefined ? {} : { p_exclude_entity_id: exclude }),
        }),
        at('participation_versions', 'participantCounts'),
      );
    },

    /** The ids of the release's events that an authored containment rule puts inside this one. */
    async subEventIds(release: PublishedRelease, eventId: string): Promise<string[]> {
      return rows(
        await db.rpc('tw_released_sub_events', { p_release_id: release.id, p_event_id: eventId }),
        at('timing_rule_versions', 'subEventIds'),
      ).map((row) => row.event_id);
    },

    /** The narratives of these participations at the revisions the release pins. */
    async narratives(
      release: PublishedRelease,
      participationIds: readonly string[],
    ): Promise<Narrative[]> {
      const pins = await pinsOf(db, release, 'participation', participationIds);
      return inPinChunks(pins, async (chunk) =>
        rows(
          await db
            .from('participation_versions')
            .select(NARRATIVE)
            .or(orPinned('participation_id', chunk))
            .limit(chunk.length),
          at('participation_versions', 'narratives'),
        ),
      );
    },

    /**
     * The passages of the release (those among `ids` when given, of one kind, of one surah, or
     * of one hadith collection), at the revisions it pins and without their notes, in no
     * particular order. The service puts them in the order a reader finds them in.
     */
    async releasedPassages(
      release: PublishedRelease,
      filter: PassageFilter,
    ): Promise<ReleasedPassage[]> {
      if (filter.ids?.length === 0) {
        return [];
      }
      return listAll(
        () =>
          db
            .rpc('tw_released_passages', {
              p_release_id: release.id,
              ...(filter.ids === undefined ? {} : { p_passage_ids: [...filter.ids] }),
              ...(filter.kind === undefined ? {} : { p_kind: filter.kind }),
              ...(filter.surah === undefined ? {} : { p_surah: filter.surah }),
              ...(filter.collectionKey === undefined
                ? {}
                : { p_collection_key: filter.collectionKey }),
            })
            .order('passage_id'),
        at('passage_versions', 'releasedPassages'),
      );
    },

    /** The note of a passage at the revision the release pins (`revision` of `releasedPassages`). */
    async passageNote(passageId: string, revision: number): Promise<PassageNote | null> {
      return maybeRow(
        await db
          .from('passage_versions')
          .select('note, note_schema_version, note_refs')
          .eq('passage_id', passageId)
          .eq('revision', revision)
          .maybeSingle(),
        at('passage_versions', 'passageNote'),
      );
    },

    /** The events tied to the pinned revisions of some passages, or the passages tied to some events. */
    async passageLinks(
      release: PublishedRelease,
      filter: { readonly passageIds?: readonly string[]; readonly eventIds?: readonly string[] },
    ): Promise<ReleasedPassageLink[]> {
      if (filter.passageIds?.length === 0 || filter.eventIds?.length === 0) {
        return [];
      }
      return listAll(
        () =>
          db
            .rpc('tw_released_passage_links', {
              p_release_id: release.id,
              ...(filter.passageIds === undefined ? {} : { p_passage_ids: [...filter.passageIds] }),
              ...(filter.eventIds === undefined ? {} : { p_event_ids: [...filter.eventIds] }),
            })
            .order('passage_id')
            .order('event_id')
            .order('relation'),
        at('passage_links', 'passageLinks'),
      );
    },

    /** How many Quran passages the release has of each surah (a surah with none is absent). */
    async surahCounts(release: PublishedRelease): Promise<Map<number, number>> {
      const found = rows(
        await db.rpc('tw_released_surah_counts', { p_release_id: release.id }).limit(114),
        at('passage_versions', 'surahCounts'),
      );
      return new Map(found.map((count) => [count.surah, count.n]));
    },

    /** The names of these hadith collections, by key (a reference to a collection is named with them). */
    async hadithCollections(keys: readonly string[]): Promise<CollectionNames[]> {
      return inChunks([...new Set(keys)], async (chunk) =>
        rows(
          await db
            .from('hadith_collections')
            .select('key, name_en, name_ar')
            .in('key', chunk)
            .limit(chunk.length),
          at('hadith_collections', 'hadithCollections'),
        ),
      );
    },

    /** The release's reading paths whose perspective is this entity, by path id. */
    async pathsOfPerspective(release: PublishedRelease, entityId: string): Promise<ReleasedPath[]> {
      return pathsOf(await allPinsOf(db, release, 'reading_path'), entityId);
    },

    /** Every reading path of the release with its items, by path id. */
    async releasedPaths(release: PublishedRelease): Promise<ReleasedPath[]> {
      return pathsOf(await allPinsOf(db, release, 'reading_path'));
    },

    /** One reading path of the release with its items, or `null` when the release does not pin it. */
    async releasedPath(release: PublishedRelease, id: string): Promise<ReleasedPath | null> {
      const [path] = await pathsOf(await pinsOf(db, release, 'reading_path', [id]));
      return path ?? null;
    },

    /** The featured comparisons of the release, by id. */
    async featuredComparisons(release: PublishedRelease): Promise<ReleasedFeaturedComparison[]> {
      const pins = await allPinsOf(db, release, 'featured_comparison');
      const versions = await inPinChunks(pins, async (chunk) =>
        rows(
          await db
            .from('featured_comparison_versions')
            .select(FEATURED_VERSION)
            .or(orPinned('featured_comparison_id', chunk))
            .limit(chunk.length),
          at('featured_comparison_versions', 'featuredComparisons'),
        ),
      );
      return versions
        .map(({ revision, view_window: window, ...version }) => ({
          ...version,
          view_window: decodeViewWindow(
            window,
            at('featured_comparison_versions', 'featuredComparisons'),
            `view_window of ${version.featured_comparison_id} revision ${String(revision)}`,
          ),
        }))
        .sort((a, b) => (a.featured_comparison_id < b.featured_comparison_id ? -1 : 1));
    },
  };
}

export type PublicContentRepo = ReturnType<typeof createPublicContentRepo>;
