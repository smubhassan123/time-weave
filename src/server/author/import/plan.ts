import 'server-only';

import { canonicalJson } from '@/server/helpers/canonical-hash';
import { createEntityOperation, lifespanSlugOf, slugOf } from '@/shared/authoring';
import {
  entityNamesV1Schema,
  entityTypeConventions,
  honorificKeySchema,
  imageryPolicyIssue,
  imageryPolicySchema,
  nameTexts,
  personNameParts,
} from '@/shared/conventions';
import { createMentionIndex } from '@/shared/editor';
import type { MentionIndex, MentionTarget } from '@/shared/editor';
import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import {
  entityVersionSchema,
  eventVersionSchema,
  participationVersionSchema,
  sourceVersionSchema,
} from '@/shared/model';
import type {
  EntityType,
  EntityVersion,
  ImportCounts,
  ImportFlag,
  ImportKind,
  ImportRowError,
  ImportSection,
  Operation,
  WorkspaceTarget,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { markdownToAccount, markdownToStory } from './markdown';
import type { NameLookup, Unresolved } from './markdown';
import type { ImportRecords, Row } from './read-file';
import { ruleOfRecord } from './rule-record';
import type { World } from './world';

const text = strings.author.workspace.import.errors;

export interface Plan {
  /** In the order they must be saved: sources, entities, events, participations, rules. */
  readonly operations: readonly Operation[];
  readonly added: ImportCounts;
  readonly updated: ImportCounts;
  readonly unchanged: ImportCounts;
  readonly errors: readonly ImportRowError[];
  readonly flagged: readonly ImportFlag[];
}

const emptyCounts = (): ImportCounts => ({
  person: 0,
  polity: 0,
  group: 0,
  event: 0,
  participation: 0,
  rule: 0,
  source: 0,
});

/** What the plan knows of an entity or event that a record may point at: in the file, or in the workspace. */
interface EntityState {
  readonly id: string;
  readonly archived: boolean;
  readonly title: string;
  /** Every text that names it, for `[[Name]]`. */
  forms: readonly string[];
}
interface EventState {
  readonly id: string;
  readonly archived: boolean;
  readonly title: string;
  readonly ownerEntityId: string | null;
}

/** An id and a slug of a kind of record, each leading to its state. */
interface Directory<T extends { readonly id: string }> {
  readonly byId: Map<string, T>;
  readonly bySlug: Map<string, T>;
}

const directory = <T extends { readonly id: string }>(): Directory<T> => ({
  byId: new Map(),
  bySlug: new Map(),
});

/** The record an id or a slug names. An id is tried first, since an id is also a valid slug. */
const lookup = <T extends { readonly id: string }>(dir: Directory<T>, reference: string) =>
  dir.byId.get(reference) ?? dir.bySlug.get(reference);

interface State {
  readonly world: World;
  readonly newId: () => string;
  readonly errors: ImportRowError[];
  readonly flagged: ImportFlag[];
  readonly added: ImportCounts;
  readonly updated: ImportCounts;
  readonly unchanged: ImportCounts;
  readonly operations: Record<ImportSection, Operation[]>;
  /** The sources a record may cite. */
  readonly sourceIds: Set<string>;
  readonly entities: Directory<EntityState>;
  readonly events: Directory<EventState>;
  /** The file's records seen so far, by key, with the row they were first on. */
  readonly seen: Map<string, number>;
}

const fail = (
  state: State,
  section: ImportSection,
  row: number,
  column: string | null,
  message: string,
): void => {
  state.errors.push({ section, row, column, message });
};

const failIssues = (
  state: State,
  section: ImportSection,
  row: number,
  issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[],
  prefix = '',
): void => {
  for (const issue of issues) {
    const column = prefix + issue.path.map(String).join('.');
    fail(state, section, row, column === '' ? null : column, issue.message);
  }
};

/** Whether a key was met before in the file; if so, says so on this row. */
function repeated(state: State, section: ImportSection, row: number, key: string): boolean {
  const first = state.seen.get(`${section}:${key}`);
  if (first !== undefined) {
    fail(state, section, row, null, fillTemplate(text.twice, { row: first }));
    return true;
  }
  state.seen.set(`${section}:${key}`, row);
  return false;
}

/** What the file gives, or the current value when it leaves the field out (`null` clears). */
const given = <T>(value: T | undefined, current: T): T => (value === undefined ? current : value);

const sameSources = (a: readonly string[], b: readonly string[]): boolean =>
  canonicalJson([...a].sort()) === canonicalJson([...b].sort());

/** The sources a record cites, each of which must exist; the current ones when the file says nothing. */
function sourcesOf(
  state: State,
  section: ImportSection,
  row: number,
  wanted: readonly string[] | undefined,
  current: readonly string[],
): string[] {
  const ids = [...new Set(wanted ?? current)];
  for (const id of ids) {
    if (!state.sourceIds.has(id)) {
      fail(state, section, row, 'sourceIds', fillTemplate(text.unknownSource, { id }));
    }
  }
  return ids;
}

function flag(
  state: State,
  where: { section: ImportSection; row: number; title: string; target: WorkspaceTarget | null },
  column: string,
  unresolved: readonly Unresolved[],
): void {
  for (const { name, reason } of unresolved) {
    state.flagged.push({
      section: where.section,
      row: where.row,
      title: where.title,
      column,
      name,
      reason: reason === 'ambiguous' ? 'ambiguous' : 'unknown',
      target: where.target,
    });
  }
}

/** Records the outcome of one record: written as new, written as changed, or already as the file says. */
function settle(
  state: State,
  section: ImportSection,
  kind: ImportKind,
  outcome: 'added' | 'updated' | 'unchanged',
  operation: Operation | null,
): void {
  state[outcome][kind] += 1;
  if (operation !== null) {
    state.operations[section].push(operation);
  }
}

// Sources ------------------------------------------------------------------------------------

function planSources(state: State, rows: ImportRecords['sources']) {
  const held = new Map(state.world.sources.map((source) => [source.id, source]));
  for (const { row, record } of rows) {
    if (repeated(state, 'sources', row, record.sourceId)) {
      continue;
    }
    const existing = held.get(record.sourceId);
    if (existing?.archived === true) {
      fail(state, 'sources', row, 'sourceId', text.archived);
      continue;
    }
    const current = existing?.version;
    if (current === undefined && (record.kind === undefined || record.title === undefined)) {
      fail(
        state,
        'sources',
        row,
        record.kind === undefined ? 'kind' : 'title',
        text.sourceRequired,
      );
      continue;
    }
    const version = sourceVersionSchema.safeParse({
      kind: given(record.kind, current?.kind),
      title: given(record.title, current?.title),
      author: given(record.author, current?.author ?? null),
      locator: given(record.locator, current?.locator ?? null),
      url: given(record.url, current?.url ?? null),
      note: given(record.note, current?.note ?? null),
    });
    if (!version.success) {
      failIssues(state, 'sources', row, version.error.issues);
    } else if (existing === undefined) {
      settle(state, 'sources', 'source', 'added', {
        op: 'save_source',
        sourceId: record.sourceId,
        version: version.data,
      });
    } else if (canonicalJson(version.data) === canonicalJson(existing.version)) {
      settle(state, 'sources', 'source', 'unchanged', null);
    } else {
      settle(state, 'sources', 'source', 'updated', {
        op: 'save_source',
        sourceId: record.sourceId,
        version: version.data,
      });
    }
  }
}

// Entities ------------------------------------------------------------------------------------

type WorldEntity = World['entities'][number];

/** An entity of the file, matched or new, once its name is known and before its story is read. */
interface EntityDraft {
  readonly row: number;
  readonly record: Row<ImportRecords['entities'][number]['record']>['record'];
  readonly id: string;
  readonly slug: string;
  readonly existing: WorldEntity | undefined;
  readonly lifespanEventId: string;
  readonly names: EntityNames;
}
type EntityNames = ReturnType<typeof entityNamesV1Schema.parse>;

/** Matches an entity of the file to the workspace by id, then slug; or makes it new. */
function openEntity(
  state: State,
  { row, record }: ImportRecords['entities'][number],
): EntityDraft | null {
  const { world } = state;
  const byId = world.entities.find((entity) => entity.id === record.entityId);
  const bySlug = world.entities.find((entity) => entity.slug === record.slug);
  const existing = byId ?? bySlug;
  const id = existing?.id ?? record.entityId ?? state.newId();
  if (
    (byId !== undefined && bySlug !== undefined && byId.id !== bySlug.id) ||
    (existing !== undefined && record.entityId !== undefined && record.entityId !== existing.id)
  ) {
    fail(state, 'entities', row, 'slug', text.idAndSlugDiffer);
    return null;
  }
  if (repeated(state, 'entities', row, id)) {
    return null;
  }
  if (existing?.archived === true) {
    fail(state, 'entities', row, null, text.archived);
    return null;
  }
  if (existing !== undefined && existing.entityType !== record.entityType) {
    fail(
      state,
      'entities',
      row,
      'entityType',
      fillTemplate(text.typeChanged, { was: existing.entityType }),
    );
    return null;
  }
  const names = entityNamesV1Schema.safeParse(
    record.names === undefined ? existing?.version.names : { version: 1, ...record.names },
  );
  if (!names.success) {
    if (record.names === undefined && existing === undefined) {
      fail(state, 'entities', row, 'names.english', text.nameRequired);
    } else {
      failIssues(state, 'entities', row, names.error.issues, 'names.');
    }
    return null;
  }
  if (record.entityType !== 'person') {
    const stray = personNameParts.filter((part) => names.data[part] !== undefined);
    for (const part of stray) {
      fail(
        state,
        'entities',
        row,
        `names.${part}`,
        fillTemplate(text.namePart, { type: record.entityType, part }),
      );
    }
    if (stray.length > 0) {
      return null;
    }
  }
  const slug = existing?.slug ?? record.slug ?? slugOf(names.data.english, id);
  if (repeated(state, 'entities', row, `slug ${slug}`)) {
    return null;
  }
  if (existing === undefined && state.events.bySlug.has(lifespanSlugOf(slug))) {
    fail(
      state,
      'entities',
      row,
      'slug',
      fillTemplate(text.slugTaken, { slug: lifespanSlugOf(slug) }),
    );
    return null;
  }
  return {
    row,
    record,
    id,
    slug,
    existing,
    lifespanEventId: existing?.lifespanEventId ?? state.newId(),
    names: names.data,
  };
}

/** `[[Name]]` is a mention when exactly one entity of the workspace or the file has that name. */
function nameLookupOf(state: State): NameLookup {
  const targets: MentionTarget[] = [...state.entities.byId.values()]
    .filter((entity) => !entity.archived)
    .map((entity) => ({ id: entity.id, forms: entity.forms }));
  const index: MentionIndex<MentionTarget> = createMentionIndex(targets);
  return (name) => {
    const owners = index.owners.get(normalizeSearchText(name));
    const [only] = owners ?? [];
    if (owners === undefined) {
      return { kind: 'unknown' };
    }
    return owners.size === 1 && only !== undefined
      ? { kind: 'one', entityId: only }
      : { kind: 'ambiguous' };
  };
}

/** What the conventions refuse that the model's schema does not: an honorific, an imagery policy, an ongoing life. */
function conventionIssues(
  version: EntityVersion,
  entityType: EntityType,
): { readonly column: string; readonly message: string }[] {
  const issues: { column: string; message: string }[] = [];
  const honorific =
    version.honorificKey === null ? null : honorificKeySchema.safeParse(version.honorificKey);
  if (honorific?.success === false) {
    issues.push({ column: 'honorificKey', message: honorific.error.issues[0]?.message ?? '' });
  }
  const policy = imageryPolicySchema.safeParse(version.imageryPolicy);
  if (!policy.success) {
    issues.push({ column: 'imageryPolicy', message: policy.error.issues[0]?.message ?? '' });
  } else if (
    imageryPolicyIssue(honorific?.success === true ? honorific.data : null, policy.data) !== null
  ) {
    issues.push({ column: 'imageryPolicy', message: text.imagery });
  }
  if (version.isOngoing && !entityTypeConventions[entityType].canBeOngoing) {
    issues.push({
      column: 'isOngoing',
      message: fillTemplate(text.cannotBeOngoing, { type: entityType }),
    });
  }
  return issues;
}

function finishEntity(state: State, draft: EntityDraft, nameLookup: NameLookup): void {
  const { row, record, id, existing, names } = draft;
  const current = existing?.version;
  const title = names.english;
  const story =
    record.body === undefined
      ? { value: current?.body ?? null, unresolved: [] }
      : markdownToStory(record.body ?? '', nameLookup);
  flag(
    state,
    { section: 'entities', row, title, target: { type: 'entity', id } },
    'body',
    story.unresolved,
  );

  const version = entityVersionSchema.safeParse({
    entityId: id,
    displayName: names.english,
    names,
    aliases: given(record.aliases, current?.aliases ?? []),
    summary: given(record.summary, current?.summary ?? null),
    body: story.value,
    isOngoing: given(record.isOngoing, current?.isOngoing ?? false),
    honorificKey: given(record.honorificKey, current?.honorificKey ?? null),
    imageryPolicy: given(record.imageryPolicy, current?.imageryPolicy ?? 'default'),
  });
  if (!version.success) {
    failIssues(state, 'entities', row, version.error.issues);
    return;
  }
  for (const { column, message } of conventionIssues(version.data, record.entityType)) {
    fail(state, 'entities', row, column, message);
  }
  const sourceIds = sourcesOf(state, 'entities', row, record.sourceIds, existing?.sourceIds ?? []);

  if (existing === undefined) {
    settle(
      state,
      'entities',
      record.entityType,
      'added',
      createEntityOperation({
        slug: draft.slug,
        entityType: record.entityType,
        version: version.data,
        sourceIds,
        lifespanEventId: draft.lifespanEventId,
      }),
    );
  } else if (
    canonicalJson(version.data) === canonicalJson(existing.version) &&
    sameSources(sourceIds, existing.sourceIds)
  ) {
    settle(state, 'entities', record.entityType, 'unchanged', null);
  } else {
    settle(state, 'entities', record.entityType, 'updated', {
      op: 'save_entity',
      version: version.data,
      sourceIds,
    });
  }
}

function planEntities(state: State, rows: ImportRecords['entities']): NameLookup {
  const drafts = rows.flatMap((entry) => {
    const draft = openEntity(state, entry);
    return draft === null ? [] : [draft];
  });
  // Every name is known before any story is read, so a story can mention an entity of the file.
  for (const draft of drafts) {
    const { id, slug, names, record, existing } = draft;
    const aliases = given(record.aliases, existing?.version.aliases ?? []);
    const entity: EntityState = {
      id,
      archived: false,
      title: names.english,
      forms: nameTexts(names.english, aliases, names),
    };
    state.entities.byId.set(id, entity);
    state.entities.bySlug.set(slug, entity);
    const lifespan: EventState = {
      id: draft.lifespanEventId,
      archived: false,
      title: fillTemplate(strings.author.entity.editor.lifespanTitle, { name: names.english }),
      ownerEntityId: id,
    };
    state.events.byId.set(lifespan.id, lifespan);
    state.events.bySlug.set(lifespanSlugOf(slug), lifespan);
  }
  const nameLookup = nameLookupOf(state);
  for (const draft of drafts) {
    finishEntity(state, draft, nameLookup);
  }
  return nameLookup;
}

// Events -------------------------------------------------------------------------------------

function planEvents(state: State, rows: ImportRecords['events'], nameLookup: NameLookup): void {
  const held = new Map(state.world.events.map((event) => [event.id, event]));
  for (const { row, record } of rows) {
    const byId = record.eventId === undefined ? undefined : state.events.byId.get(record.eventId);
    const bySlug = record.slug === undefined ? undefined : state.events.bySlug.get(record.slug);
    const known = byId ?? bySlug;
    if (
      (byId !== undefined && bySlug !== undefined && byId.id !== bySlug.id) ||
      (known !== undefined && record.eventId !== undefined && record.eventId !== known.id)
    ) {
      fail(state, 'events', row, 'slug', text.idAndSlugDiffer);
      continue;
    }
    if (known?.ownerEntityId !== undefined && known.ownerEntityId !== null) {
      fail(state, 'events', row, null, text.lifespanOwned);
      continue;
    }
    if (known?.archived === true) {
      fail(state, 'events', row, null, text.archived);
      continue;
    }
    const existing = known === undefined ? undefined : held.get(known.id);
    const current = existing?.version;
    const title = given(record.title, current?.title);
    if (title === undefined) {
      fail(state, 'events', row, 'title', text.titleRequired);
      continue;
    }
    const id = known?.id ?? record.eventId ?? state.newId();
    if (repeated(state, 'events', row, id)) {
      continue;
    }
    const kind = given(record.kind, current?.kind ?? 'momentary');
    const displayClass = given(
      record.displayClass,
      current?.displayClass ?? (kind === 'duration' ? 'period' : 'event'),
    );
    if (displayClass === 'lifespan') {
      fail(state, 'events', row, 'displayClass', text.lifespanDisplay);
      continue;
    }
    const story =
      record.body === undefined
        ? { value: current?.body ?? null, unresolved: [] }
        : markdownToStory(record.body ?? '', nameLookup);
    flag(
      state,
      { section: 'events', row, title, target: { type: 'event', id } },
      'body',
      story.unresolved,
    );
    const version = eventVersionSchema.safeParse({
      eventId: id,
      title,
      titleAr: given(record.titleAr, current?.titleAr ?? null),
      summary: given(record.summary, current?.summary ?? null),
      body: story.value,
      kind,
      displayClass,
      placeId: current?.placeId ?? null,
      look: given(record.look, current?.look ?? 'default'),
    });
    if (!version.success) {
      failIssues(state, 'events', row, version.error.issues);
      continue;
    }
    const sourceIds = sourcesOf(state, 'events', row, record.sourceIds, existing?.sourceIds ?? []);
    const slug = existing?.slug ?? record.slug ?? slugOf(title, id, 'event');
    const event: EventState = { id, archived: false, title, ownerEntityId: null };
    state.events.byId.set(id, event);
    state.events.bySlug.set(slug, event);
    if (existing === undefined) {
      settle(state, 'events', 'event', 'added', {
        op: 'create_event',
        slug,
        version: version.data,
        sourceIds,
      });
    } else if (
      canonicalJson(version.data) === canonicalJson(existing.version) &&
      sameSources(sourceIds, existing.sourceIds)
    ) {
      settle(state, 'events', 'event', 'unchanged', null);
    } else {
      settle(state, 'events', 'event', 'updated', {
        op: 'save_event',
        version: version.data,
        sourceIds,
      });
    }
  }
}

// Participations -----------------------------------------------------------------------------

function planParticipations(
  state: State,
  rows: ImportRecords['participations'],
  nameLookup: NameLookup,
): void {
  const { world } = state;
  /** The next editorial order of each event: after the participations it has. */
  const nextOrder = new Map<string, number>();
  const orderAfter = (eventId: string): number => {
    const next =
      nextOrder.get(eventId) ??
      Math.max(
        -1,
        ...world.participations
          .filter((part) => part.version.eventId === eventId && !part.archived)
          .map((part) => part.version.editorialOrder),
      ) + 1;
    nextOrder.set(eventId, next + 1);
    return next;
  };
  for (const { row, record } of rows) {
    const entity = lookup(state.entities, record.entity);
    const event = lookup(state.events, record.event);
    if (entity === undefined || event === undefined) {
      const [column, ref, kind] =
        entity === undefined
          ? (['entity', record.entity, text.kindOf.entity] as const)
          : (['event', record.event, text.kindOf.event] as const);
      fail(state, 'participations', row, column, fillTemplate(text.unknownRecord, { ref, kind }));
      continue;
    }
    if (entity.archived || event.archived) {
      fail(state, 'participations', row, entity.archived ? 'entity' : 'event', text.archived);
      continue;
    }
    if (!world.roles.has(record.roleKey)) {
      fail(
        state,
        'participations',
        row,
        'roleKey',
        fillTemplate(text.unknownRole, { role: record.roleKey }),
      );
      continue;
    }
    if (repeated(state, 'participations', row, `${entity.id}:${event.id}:${record.roleKey}`)) {
      continue;
    }
    const existing = world.participations.find(
      ({ version }) =>
        version.entityId === entity.id &&
        version.eventId === event.id &&
        version.roleKey === record.roleKey,
    );
    if (existing?.archived === true) {
      fail(state, 'participations', row, null, text.archived);
      continue;
    }
    const current = existing?.version;
    const title = `${entity.title} · ${event.title}`;
    const target: WorkspaceTarget =
      event.ownerEntityId === null
        ? { type: 'event', id: event.id }
        : { type: 'entity', id: event.ownerEntityId };
    const account =
      record.narrative === undefined
        ? { value: current?.narrative ?? null, unresolved: [] }
        : markdownToAccount(record.narrative ?? '', nameLookup);
    flag(state, { section: 'participations', row, title, target }, 'narrative', account.unresolved);
    const version = participationVersionSchema.safeParse({
      entityId: entity.id,
      eventId: event.id,
      roleKey: record.roleKey,
      roleLabel: given(record.roleLabel, current?.roleLabel ?? null),
      headline: given(record.headline, current?.headline ?? null),
      narrative: account.value,
      editorialOrder: given(record.editorialOrder, current?.editorialOrder ?? orderAfter(event.id)),
      impliedRulesEnabled: given(record.impliedRulesEnabled, current?.impliedRulesEnabled ?? true),
    });
    if (!version.success) {
      failIssues(state, 'participations', row, version.error.issues);
      continue;
    }
    const sourceIds = sourcesOf(
      state,
      'participations',
      row,
      record.sourceIds,
      existing?.sourceIds ?? [],
    );
    const operation: Operation = {
      op: 'save_participation',
      participationId: existing?.id ?? state.newId(),
      version: version.data,
      sourceIds,
    };
    if (existing === undefined) {
      settle(state, 'participations', 'participation', 'added', operation);
    } else if (
      canonicalJson(version.data) === canonicalJson(existing.version) &&
      sameSources(sourceIds, existing.sourceIds)
    ) {
      settle(state, 'participations', 'participation', 'unchanged', null);
    } else {
      settle(state, 'participations', 'participation', 'updated', operation);
    }
  }
}

// Rules --------------------------------------------------------------------------------------

function planRules(state: State, rows: ImportRecords['rules']): void {
  const held = new Map(state.world.rules.map((rule) => [rule.id, rule]));
  const eventId = (reference: string): string | null => {
    const event = lookup(state.events, reference);
    return event === undefined || event.archived ? null : event.id;
  };
  for (const { row, record } of rows) {
    if (repeated(state, 'rules', row, record.ruleId)) {
      continue;
    }
    const existing = held.get(record.ruleId);
    if (existing?.archived === true) {
      fail(state, 'rules', row, 'ruleId', text.archived);
      continue;
    }
    const made = ruleOfRecord(record.rule, eventId);
    if (!made.ok) {
      fail(state, 'rules', row, 'rule', made.message);
      continue;
    }
    const sourceIds = sourcesOf(state, 'rules', row, record.sourceIds, existing?.sourceIds ?? []);
    const operation: Operation = {
      op: 'save_rule',
      ruleId: record.ruleId,
      rule: made.rule,
      sourceIds,
    };
    if (existing === undefined) {
      settle(state, 'rules', 'rule', 'added', operation);
    } else if (
      existing.rule !== null &&
      canonicalJson(made.rule) === canonicalJson(existing.rule) &&
      sameSources(sourceIds, existing.sourceIds)
    ) {
      settle(state, 'rules', 'rule', 'unchanged', null);
    } else {
      settle(state, 'rules', 'rule', 'updated', operation);
    }
  }
}

// The plan -----------------------------------------------------------------------------------

function registerWorld(state: State): void {
  for (const entity of state.world.entities) {
    const { version } = entity;
    const names = entityNamesV1Schema.safeParse(version.names);
    const held: EntityState = {
      id: entity.id,
      archived: entity.archived,
      title: version.displayName,
      forms: nameTexts(version.displayName, version.aliases, names.success ? names.data : null),
    };
    state.entities.byId.set(entity.id, held);
    state.entities.bySlug.set(entity.slug, held);
  }
  for (const event of state.world.events) {
    const held: EventState = {
      id: event.id,
      archived: event.archived,
      title: event.version.title,
      ownerEntityId: event.ownerEntityId,
    };
    state.events.byId.set(event.id, held);
    state.events.bySlug.set(event.slug, held);
  }
  for (const source of state.world.sources) {
    if (!source.archived) {
      state.sourceIds.add(source.id);
    }
  }
}

/**
 * What an import file would change in the workspace (plan 7.8): the operations of one workspace
 * edit, a count of what is new, changed, and already as the file says, the rows that cannot be
 * imported, and the names left as plain text. A file with any error imports nothing, so a caller
 * saves the operations only when `errors` is empty. `newId` allocates the id of a new record.
 */
export function planImport(records: ImportRecords, world: World, newId: () => string): Plan {
  const state: State = {
    world,
    newId,
    errors: [],
    flagged: [],
    added: emptyCounts(),
    updated: emptyCounts(),
    unchanged: emptyCounts(),
    operations: { sources: [], entities: [], events: [], participations: [], rules: [] },
    sourceIds: new Set(),
    entities: directory(),
    events: directory(),
    seen: new Map(),
  };
  registerWorld(state);
  for (const { record } of records.sources) {
    state.sourceIds.add(record.sourceId);
  }
  planSources(state, records.sources);
  const nameLookup = planEntities(state, records.entities);
  planEvents(state, records.events, nameLookup);
  planParticipations(state, records.participations, nameLookup);
  planRules(state, records.rules);
  const { operations } = state;
  return {
    operations: [
      ...operations.sources,
      ...operations.entities,
      ...operations.events,
      ...operations.participations,
      ...operations.rules,
    ],
    added: state.added,
    updated: state.updated,
    unchanged: state.unchanged,
    errors: state.errors,
    flagged: state.flagged,
  };
}
