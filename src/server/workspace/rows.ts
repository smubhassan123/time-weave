import 'server-only';

import type { TableInsert } from '@/server/repo';
import type {
  AccountField,
  EntityVersion,
  EventVersion,
  ParticipationVersion,
  PlaceVersion,
  ReadingPathItem,
  ReadingPathVersion,
  SourceVersion,
  StoryField,
  TimingRule,
} from '@/shared/model';
import type { Json } from '@/shared/types';

import type { RichTextDeriver } from './deps';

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

/** The five columns of a rich-text field (ADR 0002), all null for an empty field. */
function richText(rt: RichTextDeriver, field: StoryField | AccountField | null) {
  if (field === null) {
    return { doc: null, schemaVersion: null, text: null, search: null, refs: null };
  }
  const derived = rt.derive(field);
  return {
    doc: json(field.doc),
    schemaVersion: field.schemaVersion,
    text: derived.text,
    search: derived.search,
    refs: derived.refs,
  };
}

function bodyColumns(rt: RichTextDeriver, field: StoryField | null) {
  const body = richText(rt, field);
  return {
    body: body.doc,
    body_schema_version: body.schemaVersion,
    body_text: body.text,
    body_search: body.search,
    body_refs: body.refs,
  };
}

function narrativeColumns(rt: RichTextDeriver, field: AccountField | null) {
  const narrative = richText(rt, field);
  return {
    narrative: narrative.doc,
    narrative_schema_version: narrative.schemaVersion,
    narrative_text: narrative.text,
    narrative_search: narrative.search,
    narrative_refs: narrative.refs,
  };
}

export function entityVersionRow(
  rt: RichTextDeriver,
  revision: number,
  version: EntityVersion,
): TableInsert<'entity_versions'> {
  return {
    entity_id: version.entityId,
    revision,
    display_name: version.displayName,
    names: json(version.names),
    aliases: version.aliases,
    name_search: rt.normalize([version.displayName, ...version.aliases].join(' ')),
    summary: version.summary,
    ...bodyColumns(rt, version.body),
    is_ongoing: version.isOngoing,
    honorific_key: version.honorificKey,
    imagery_policy: version.imageryPolicy,
  };
}

export function eventVersionRow(
  rt: RichTextDeriver,
  revision: number,
  version: EventVersion,
): TableInsert<'event_versions'> {
  return {
    event_id: version.eventId,
    revision,
    title: version.title,
    title_ar: version.titleAr,
    title_search: rt.normalize([version.title, version.titleAr ?? ''].join(' ').trim()),
    summary: version.summary,
    ...bodyColumns(rt, version.body),
    kind: version.kind,
    display_class: version.displayClass,
    place_id: version.placeId,
    look: version.look,
  };
}

export function participationVersionRow(
  rt: RichTextDeriver,
  participationId: string,
  revision: number,
  version: ParticipationVersion,
): TableInsert<'participation_versions'> {
  return {
    participation_id: participationId,
    revision,
    entity_id: version.entityId,
    event_id: version.eventId,
    role_key: version.roleKey,
    role_label: version.roleLabel,
    headline: version.headline,
    ...narrativeColumns(rt, version.narrative),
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
    url: version.url,
    note: version.note,
  };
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

export function readingPathItemRows(
  rt: RichTextDeriver,
  pathId: string,
  revision: number,
  items: readonly ReadingPathItem[],
): TableInsert<'reading_path_items'>[] {
  return items.map((item) => ({
    path_id: pathId,
    revision,
    item_id: item.itemId,
    position: item.position,
    event_id: item.eventId,
    endpoint: item.endpoint,
    ...narrativeColumns(rt, item.narrative),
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
