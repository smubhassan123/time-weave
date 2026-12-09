import 'server-only';

import { formatNumrange } from '@/server/codec/numrange';
import type { TableInsert, TableRow } from '@/server/repo';
import { searchTextOf } from '@/server/rich-text-lookup';
import { nameTexts } from '@/shared/conventions';
import type { EntityNamesV1 } from '@/shared/conventions';
import { passageRelationSchema } from '@/shared/model';
import type {
  EntityVersion,
  EventVersion,
  FeaturedComparisonVersion,
  ParticipationVersion,
  PassageLink,
  PassageVersion,
  PlaceVersion,
  ReadingPathItem,
  ReadingPathVersion,
  SourceVersion,
  TimingRule,
} from '@/shared/model';
import type { Json } from '@/shared/types';

import type { RichTextColumns } from './fields';

/**
 * From the model's version shapes to the rows of the version tables. The model is camelCase and
 * has no identity, revision, or derived search text; the rows are snake_case and carry all
 * three.
 */

/**
 * Model values are parsed from JSON, so they are JSON. Zod's output types cannot say that (an
 * object with unknown keys is not `Json` to the compiler), so this states it once.
 */
function json(value: unknown): NonNullable<Json> {
  return value as NonNullable<Json>;
}

/**
 * The columns of a rich-text field (ADR 0002): the document, its schema version, and its
 * references, all null for an empty field. A participation's account also keeps its plain text,
 * which the path editor shows an excerpt of.
 */
function bodyColumns(field: RichTextColumns | null) {
  return {
    body: field?.doc ?? null,
    body_schema_version: field?.schemaVersion ?? null,
    body_refs: field?.refs ?? null,
  };
}

function aboutColumns(field: RichTextColumns | null) {
  return {
    about: field?.doc ?? null,
    about_schema_version: field?.schemaVersion ?? null,
    about_refs: field?.refs ?? null,
  };
}

function noteColumns(field: RichTextColumns | null) {
  return {
    note: field?.doc ?? null,
    note_schema_version: field?.schemaVersion ?? null,
    note_refs: field?.refs ?? null,
  };
}

function pathNoteColumns(field: RichTextColumns | null) {
  return {
    narrative: field?.doc ?? null,
    narrative_schema_version: field?.schemaVersion ?? null,
    narrative_refs: field?.refs ?? null,
  };
}

function accountColumns(field: RichTextColumns | null) {
  return {
    ...pathNoteColumns(field),
    narrative_text: field?.text ?? null,
  };
}

/**
 * The version rows take the derived columns of their rich-text fields as already worked out
 * (`deriveField`), because deriving them reads the database and the mappers do not.
 */
export function entityVersionRow(
  revision: number,
  version: EntityVersion,
  names: EntityNamesV1 | null,
  about: RichTextColumns | null,
): TableInsert<'entity_versions'> {
  return {
    entity_id: version.entityId,
    revision,
    display_name: version.displayName,
    names: json(version.names),
    aliases: version.aliases,
    name_search: searchTextOf(nameTexts(version.displayName, version.aliases, names)),
    summary: version.summary,
    ...aboutColumns(about),
    is_ongoing: version.isOngoing,
    honorific_key: version.honorificKey,
    avatar_key: version.avatarKey,
    imagery_policy: version.imageryPolicy,
  };
}

export function eventVersionRow(
  revision: number,
  version: EventVersion,
  body: RichTextColumns | null,
): TableInsert<'event_versions'> {
  return {
    event_id: version.eventId,
    revision,
    title: version.title,
    title_ar: version.titleAr,
    title_search: searchTextOf(
      version.titleAr === null ? [version.title] : [version.title, version.titleAr],
    ),
    summary: version.summary,
    ...bodyColumns(body),
    kind: version.kind,
    display_class: version.displayClass,
    place_id: version.placeId,
    look: version.look,
  };
}

export function participationVersionRow(
  participationId: string,
  revision: number,
  version: ParticipationVersion,
  narrative: RichTextColumns | null,
): TableInsert<'participation_versions'> {
  return {
    participation_id: participationId,
    revision,
    entity_id: version.entityId,
    event_id: version.eventId,
    role_key: version.roleKey,
    role_label: version.roleLabel,
    headline: version.headline,
    ...accountColumns(narrative),
    editorial_order: version.editorialOrder,
    implied_rules_enabled: version.impliedRulesEnabled,
  };
}

export function sourceVersionRow(
  sourceId: string,
  revision: number,
  version: SourceVersion,
): TableInsert<'source_versions'> {
  return {
    source_id: sourceId,
    revision,
    kind: version.kind,
    title: version.title,
    author: version.author,
    locator: version.locator,
    asset_id: version.assetId,
    url: version.url,
    note: version.note,
  };
}

/** A Quran passage fills the surah and ayah columns, a hadith the collection and number. */
export function passageVersionRow(
  passageId: string,
  revision: number,
  version: PassageVersion,
  note: RichTextColumns | null,
): TableInsert<'passage_versions'> {
  const { reference } = version;
  const referenceColumns =
    reference.kind === 'quran'
      ? {
          surah: reference.surah,
          first_ayah: reference.firstAyah,
          last_ayah: reference.lastAyah,
          collection_key: null,
          hadith_number: null,
        }
      : {
          surah: null,
          first_ayah: null,
          last_ayah: null,
          collection_key: reference.collectionKey,
          hadith_number: reference.number,
        };
  return {
    passage_id: passageId,
    revision,
    kind: reference.kind,
    ...referenceColumns,
    arabic: version.arabic,
    transliteration: version.transliteration,
    translation: version.translation,
    source_id: version.sourceId,
    ...noteColumns(note),
    era_key: version.eraKey,
  };
}

export function passageLinkRows(
  passageId: string,
  revision: number,
  links: readonly PassageLink[],
): TableInsert<'passage_links'>[] {
  return links.map((link) => ({
    passage_id: passageId,
    passage_revision: revision,
    event_id: link.eventId,
    relation: link.relation,
    note: link.note ?? null,
  }));
}

/** The links a revision's rows make, as the model states them. */
export function passageLinksOf(rows: readonly TableRow<'passage_links'>[]): PassageLink[] {
  return rows.map((link) => {
    const { event_id: eventId, relation, note } = link;
    return {
      eventId,
      relation: passageRelationSchema.parse(relation),
      ...(note === null ? {} : { note }),
    };
  });
}

export function placeVersionRow(
  placeId: string,
  revision: number,
  version: PlaceVersion,
): TableInsert<'place_versions'> {
  return {
    place_id: placeId,
    revision,
    name: version.name,
    original_script_name: version.originalScriptName,
    approx_lat: version.approxLat,
    approx_lon: version.approxLon,
  };
}

export function readingPathVersionRow(
  pathId: string,
  revision: number,
  version: ReadingPathVersion,
): TableInsert<'reading_path_versions'> {
  return {
    path_id: pathId,
    revision,
    title: version.title,
    summary: version.summary,
    perspective_entity_id: version.perspectiveEntityId,
  };
}

export function featuredComparisonVersionRow(
  comparisonId: string,
  revision: number,
  version: FeaturedComparisonVersion,
): TableInsert<'featured_comparison_versions'> {
  return {
    featured_comparison_id: comparisonId,
    revision,
    title: version.title,
    summary: version.summary,
    entity_ids: version.entityIds,
    mode: version.mode,
    view_window: version.viewWindow === null ? null : formatNumrange(version.viewWindow),
    display_calendars: version.displayCalendars,
  };
}

/** `narratives[n]` holds the derived columns of the note of `items[n]`. */
export function readingPathItemRows(
  pathId: string,
  revision: number,
  items: readonly ReadingPathItem[],
  narratives: readonly (RichTextColumns | null)[],
): TableInsert<'reading_path_items'>[] {
  return items.map((item, index) => ({
    path_id: pathId,
    revision,
    item_id: item.itemId,
    position: item.position,
    event_id: item.eventId,
    endpoint: item.endpoint,
    ...pathNoteColumns(narratives[index] ?? null),
    perspective_entity_id: item.perspectiveEntityId,
  }));
}

/** The events a rule points at: `eventA`, and `eventB` when the rule relates two events. */
export function ruleEventIds(rule: TimingRule): string[] {
  return 'eventB' in rule ? [rule.eventA.eventId, rule.eventB.eventId] : [rule.eventA.eventId];
}

export function timingRuleVersionRow(
  ruleId: string,
  revision: number,
  rule: TimingRule,
): TableInsert<'timing_rule_versions'> {
  return {
    rule_id: ruleId,
    revision,
    kind: rule.kind,
    definition_schema_version: rule.definitionSchemaVersion,
    event_a_id: rule.eventA.eventId,
    event_a_endpoint: 'endpoint' in rule.eventA ? rule.eventA.endpoint : null,
    event_b_id: 'eventB' in rule ? rule.eventB.eventId : null,
    event_b_endpoint: 'eventB' in rule && 'endpoint' in rule.eventB ? rule.eventB.endpoint : null,
    definition: json(rule.definition),
    original_text: rule.originalText,
    source_calendar: rule.sourceCalendar,
    source_precision: rule.sourcePrecision,
    year_count_form: rule.yearCountForm,
    normalization_state: rule.normalizationState,
    normalization_policy_version: rule.normalizationPolicyVersion,
  };
}
