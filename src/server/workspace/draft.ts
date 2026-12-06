import 'server-only';

import type { InsertStep, PlanInsertTable, PlanStep, TableInsert, TableRow } from '@/server/repo';
import type { FeaturedComparisonVersion } from '@/server/repo/featured-comparisons';
import { readinessSchema, readinessTypeSchema } from '@/shared/model';
import type {
  ChangeKind,
  Citation,
  ChangedRecord,
  Readiness,
  ReadinessChange,
  RecordType,
} from '@/shared/model';

import type { WorkspaceDeps } from './deps';
import type { Problem, WorkspaceEditErrorKind } from './errors';
import { WorkspaceEditError } from './errors';

/** The identity row and the version row of a record, whichever kind it is. */
export type IdentityRow =
  | TableRow<'entities'>
  | TableRow<'events'>
  | TableRow<'participations'>
  | TableRow<'timing_rules'>
  | TableRow<'sources'>
  | TableRow<'places'>
  | TableRow<'passages'>
  | TableRow<'reading_paths'>
  | TableRow<'featured_comparisons'>;

export type VersionRow =
  | TableRow<'entity_versions'>
  | TableRow<'event_versions'>
  | TableRow<'participation_versions'>
  | TableRow<'timing_rule_versions'>
  | TableRow<'source_versions'>
  | TableRow<'place_versions'>
  | TableRow<'passage_versions'>
  | TableRow<'reading_path_versions'>
  | FeaturedComparisonVersion;

export const IDENTITY_TABLE = {
  entity: 'entities',
  event: 'events',
  participation: 'participations',
  timing_rule: 'timing_rules',
  source: 'sources',
  place: 'places',
  passage: 'passages',
  reading_path: 'reading_paths',
  featured_comparison: 'featured_comparisons',
} as const;

export const VERSION_TABLE = {
  entity: 'entity_versions',
  event: 'event_versions',
  participation: 'participation_versions',
  timing_rule: 'timing_rule_versions',
  source: 'source_versions',
  place: 'place_versions',
  passage: 'passage_versions',
  reading_path: 'reading_path_versions',
  featured_comparison: 'featured_comparison_versions',
} as const;

/** The records whose versions cite sources (`source_links.target_type`). */
export function citesSources(type: RecordType): boolean {
  return (
    type === 'entity' || type === 'event' || type === 'participation' || type === 'timing_rule'
  );
}

interface RecordAccess {
  identity(id: string): Promise<IdentityRow | null>;
  current(id: string): Promise<VersionRow | null>;
  version(id: string, revision: number): Promise<VersionRow | null>;
}

/** `type:id` to the identity row read ahead by `preloadIdentities` (`null`: there is none). */
type IdentityCache = Map<string, IdentityRow | null>;

function accessOf(deps: WorkspaceDeps, cache: IdentityCache): Record<RecordType, RecordAccess> {
  const { repos } = deps;
  const cached =
    (type: RecordType, read: (id: string) => Promise<IdentityRow | null>) =>
    (id: string): Promise<IdentityRow | null> => {
      const key = keyOf(type, id);
      return cache.has(key) ? Promise.resolve(cache.get(key) ?? null) : read(id);
    };
  return {
    entity: {
      identity: cached('entity', (id) => repos.entities.get(id)),
      current: (id) => repos.entities.getCurrent(id),
      version: (id, revision) => repos.entities.getVersion(id, revision),
    },
    event: {
      identity: cached('event', (id) => repos.events.get(id)),
      current: (id) => repos.events.getCurrent(id),
      version: (id, revision) => repos.events.getVersion(id, revision),
    },
    participation: {
      identity: cached('participation', (id) => repos.participations.get(id)),
      current: (id) => repos.participations.getCurrent(id),
      version: (id, revision) => repos.participations.getVersion(id, revision),
    },
    timing_rule: {
      identity: cached('timing_rule', (id) => repos.timingRules.get(id)),
      current: (id) => repos.timingRules.getCurrent(id),
      version: (id, revision) => repos.timingRules.getVersion(id, revision),
    },
    source: {
      identity: cached('source', (id) => repos.sources.get(id)),
      current: (id) => repos.sources.getCurrent(id),
      version: (id, revision) => repos.sources.getVersion(id, revision),
    },
    place: {
      identity: cached('place', (id) => repos.places.get(id)),
      current: (id) => repos.places.getCurrent(id),
      version: (id, revision) => repos.places.getVersion(id, revision),
    },
    passage: {
      identity: cached('passage', (id) => repos.passages.get(id)),
      current: (id) => repos.passages.getCurrent(id),
      version: (id, revision) => repos.passages.getVersion(id, revision),
    },
    reading_path: {
      identity: cached('reading_path', (id) => repos.readingPaths.get(id)),
      current: (id) => repos.readingPaths.getCurrent(id),
      version: (id, revision) => repos.readingPaths.getVersion(id, revision),
    },
    featured_comparison: {
      identity: cached('featured_comparison', (id) => repos.featuredComparisons.get(id)),
      current: (id) => repos.featuredComparisons.getCurrent(id),
      version: (id, revision) => repos.featuredComparisons.getVersion(id, revision),
    },
  };
}

/**
 * What one edit has planned so far. Operations read the database through `deps` and write
 * nothing: they append steps, log entries, and problems here. The edit is applied only when
 * no problem was recorded.
 *
 * Every record is changed at most once per edit (`touched`), so each log entry is the whole
 * story of its record in that edit and undo can reverse it. `created` and `referenced` let
 * later operations in the same batch see earlier ones: a rule can point at an event created
 * before it, and archiving an item is refused while another change in the edit points at it.
 */
export interface Draft {
  readonly deps: WorkspaceDeps;
  readonly access: Record<RecordType, RecordAccess>;
  /** Identity rows read ahead in bulk; `access[type].identity` answers from here first. */
  readonly identities: IdentityCache;
  readonly steps: PlanStep[];
  readonly changes: ChangedRecord[];
  readonly readiness: ReadinessChange[];
  readonly problems: Problem[];
  readonly touched: Set<string>;
  readonly created: Set<string>;
  readonly referenced: Set<string>;
  /** The items this edit archives, so a redirect cannot point at one of them. */
  readonly archiving: Set<string>;
  /**
   * What a mention of an entity reads as in a rich text, by the id mentioned: the entities this
   * edit writes, and those it mentions (an entity redirected to another reads as that one).
   */
  readonly names: Map<string, { transliteration: string; aliases: string[] }>;
  /** `table:slug` of the slugs this edit claims, and `entity:event:role` of the participations it makes. */
  readonly claimed: Set<string>;
  /** The kind of the first problem recorded. */
  failure: WorkspaceEditErrorKind | null;
}

export function createDraft(deps: WorkspaceDeps): Draft {
  const identities: IdentityCache = new Map();
  return {
    deps,
    access: accessOf(deps, identities),
    identities,
    steps: [],
    changes: [],
    readiness: [],
    problems: [],
    touched: new Set(),
    created: new Set(),
    referenced: new Set(),
    archiving: new Set(),
    names: new Map(),
    claimed: new Set(),
    failure: null,
  };
}

export const keyOf = (type: RecordType, id: string): string => `${type}:${id}`;

export function reject(
  draft: Draft,
  kind: WorkspaceEditErrorKind,
  type: Problem['type'],
  id: string,
  reason: string,
): void {
  draft.problems.push({ type, id, reason });
  draft.failure ??= kind;
}

export interface EditResult {
  readonly editId: string;
  readonly changedRecords: readonly ChangedRecord[];
  readonly readinessChanges: readonly ReadinessChange[];
}

/**
 * Ends an edit: throws every problem found (nothing is written), or writes the whole plan in
 * one transaction through the repository and returns the id of the new log entry.
 */
export async function applyDraft(
  draft: Draft,
  summary: string,
  undoesEditId: string | null,
): Promise<EditResult> {
  if (draft.failure === null && draft.changes.length === 0 && draft.readiness.length === 0) {
    reject(draft, 'invalid', 'edit', '', 'changes nothing');
  }
  if (draft.failure !== null) {
    throw new WorkspaceEditError(draft.failure, draft.problems);
  }
  const editId = await draft.deps.repos.workspaceEdits.apply({
    edit: {
      created_at: draft.deps.now(),
      summary,
      changed_records: draft.changes,
      readiness_changes: draft.readiness,
      undoes_edit_id: undoesEditId,
    },
    steps: draft.steps,
  });
  return { editId, changedRecords: draft.changes, readinessChanges: draft.readiness };
}

export function insert<T extends PlanInsertTable>(table: T, row: TableInsert<T>): InsertStep<T> {
  return { op: 'insert', table, row };
}

/** Marks a record as changed by this edit. A second change to it is a problem. */
export function touch(draft: Draft, type: RecordType, id: string): boolean {
  const key = keyOf(type, id);
  if (draft.touched.has(key)) {
    reject(draft, 'invalid', type, id, 'is changed twice in one edit');
    return false;
  }
  draft.touched.add(key);
  return true;
}

export interface Revision {
  /** The revision to write: the current one plus one, or 1 for a new record. */
  readonly revision: number;
  readonly isNew: boolean;
  readonly identity: IdentityRow | null;
  readonly current: VersionRow | null;
}

/**
 * Starts a change to a record: it must be new (`create`), exist (`revise`), or either
 * (`either`), and an existing one must not be archived. Returns null, with the reason
 * recorded, when the change cannot be made.
 */
export async function startChange(
  draft: Draft,
  type: RecordType,
  id: string,
  mode: 'create' | 'revise' | 'either',
): Promise<Revision | null> {
  if (!touch(draft, type, id)) {
    return null;
  }
  const identity = await draft.access[type].identity(id);
  if (identity === null) {
    if (mode === 'revise') {
      reject(draft, 'not_found', type, id, 'does not exist');
      return null;
    }
    draft.created.add(keyOf(type, id));
    return { revision: 1, isNew: true, identity, current: null };
  }
  if (mode === 'create') {
    reject(draft, 'conflict', type, id, 'already exists');
    return null;
  }
  if (identity.archived_at !== null) {
    reject(draft, 'refused', type, id, 'is archived, and an archived item is not edited');
    return null;
  }
  const current = await draft.access[type].current(id);
  return { revision: (current?.revision ?? 0) + 1, isNew: false, identity, current };
}

/**
 * Checks that a record another record points at exists and is not archived, whether it is in
 * the database or created earlier in this edit, and remembers that the edit points at it.
 */
export async function refer(
  draft: Draft,
  type: RecordType,
  id: string,
  what: string,
): Promise<void> {
  const key = keyOf(type, id);
  draft.referenced.add(key);
  if (draft.created.has(key)) {
    return;
  }
  const found = await draft.access[type].identity(id);
  if (found === null) {
    reject(draft, 'invalid', type, id, `${what} does not exist`);
  } else if (found.archived_at !== null) {
    reject(draft, 'invalid', type, id, `${what} is archived`);
  }
}

/** The sources a record cites must exist and not be archived (a citation of one is new). */
export async function referCitations(draft: Draft, citations: readonly Citation[]): Promise<void> {
  await referAll(
    draft,
    'source',
    citations.map((citation) => citation.sourceId),
    'a cited source',
  );
}

export async function referAll(
  draft: Draft,
  type: RecordType,
  ids: readonly string[],
  what: string,
): Promise<void> {
  for (const id of ids) {
    await refer(draft, type, id, what);
  }
}

/** Claims a slug for a record created in this edit. A slug is unique among its kind. */
export async function claimSlug(
  draft: Draft,
  type: 'entity' | 'event' | 'passage' | 'reading_path' | 'featured_comparison',
  id: string,
  slug: string,
): Promise<void> {
  const { entities, events, passages, readingPaths, featuredComparisons } = draft.deps.repos;
  const claim = `${type}:slug:${slug}`;
  const holder =
    type === 'entity'
      ? await entities.getBySlug(slug)
      : type === 'event'
        ? await events.getBySlug(slug)
        : type === 'passage'
          ? await passages.getBySlug(slug)
          : type === 'reading_path'
            ? await readingPaths.getBySlug(slug)
            : await featuredComparisons.getBySlug(slug);
  if (holder !== null || draft.claimed.has(claim)) {
    reject(draft, 'conflict', type, id, `the slug "${slug}" is taken`);
  }
  draft.claimed.add(claim);
}

export interface VersionWrite {
  readonly type: RecordType;
  readonly id: string;
  readonly revision: number;
  readonly change: Extract<ChangeKind, 'created' | 'revised' | 'restored'>;
  /** The version row. Its identity row, when new, is already in the steps. */
  readonly version: InsertStep;
  readonly citations?: readonly Citation[];
  readonly assets?: readonly TableInsert<'event_assets'>[];
  readonly items?: readonly TableInsert<'reading_path_items'>[];
  readonly links?: readonly TableInsert<'passage_links'>[];
}

/**
 * Writes one new version with everything that belongs to it: the sources it cites, the
 * attachments, path items or passage links copied forward, and the end of the editor's autosaved copies
 * (a saved version replaces them). Also logs the change.
 */
export function writeVersion(draft: Draft, write: VersionWrite): void {
  const { type, id, revision } = write;
  const { steps } = draft;
  steps.push(write.version);
  if (citesSources(type)) {
    for (const citation of write.citations ?? []) {
      steps.push(
        insert('source_links', {
          source_id: citation.sourceId,
          target_type: type,
          target_id: id,
          target_revision: revision,
          locator: citation.locator ?? null,
        }),
      );
    }
  }
  for (const asset of write.assets ?? []) {
    steps.push(insert('event_assets', asset));
  }
  for (const item of write.items ?? []) {
    steps.push(insert('reading_path_items', item));
  }
  for (const link of write.links ?? []) {
    steps.push(insert('passage_links', link));
  }
  if (type === 'entity' || type === 'event' || type === 'participation' || type === 'passage') {
    steps.push({ op: 'delete_working_copies', target_type: type, target_id: id });
  }
  for (const item of write.items ?? []) {
    steps.push({
      op: 'delete_working_copies',
      target_type: 'reading_path_item',
      target_id: item.item_id,
    });
  }
  draft.changes.push({ type, id, revision, change: write.change });
}

/** Archives a record: sets `archived_at`. Its versions stay. `revision` is the current one. */
export function archiveStep(draft: Draft, type: RecordType, id: string, revision: number): void {
  draft.steps.push({
    op: 'update',
    table: IDENTITY_TABLE[type],
    id,
    set: { archived_at: draft.deps.now() },
  });
  draft.changes.push({ type, id, revision, change: 'archived' });
}

/** The identity row of a record that is ready or draft, or `null` when there is none. */
export async function readinessRow(draft: Draft, type: ReadinessChange['type'], id: string) {
  const found = await draft.access[type].identity(id);
  return found !== null && 'readiness' in found ? found : null;
}

/** Changes a readiness flag and logs the change. `from` is the flag as the database holds it. */
export function readinessStep(
  draft: Draft,
  type: ReadinessChange['type'],
  id: string,
  from: string,
  to: Readiness,
): void {
  draft.steps.push({ op: 'update', table: IDENTITY_TABLE[type], id, set: { readiness: to } });
  draft.readiness.push({ type, id, from: readinessSchema.parse(from), to });
}

/**
 * Reads the identity rows of `ids` in bulk, so the operations that follow find them in
 * `draft.identities` instead of reading one by one. An id with no row is remembered as missing.
 * Only the records with a readiness flag can be read ahead.
 */
export async function preloadIdentities(
  draft: Draft,
  type: ReadinessChange['type'],
  ids: readonly string[],
): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !draft.identities.has(keyOf(type, id)));
  if (missing.length === 0) {
    return;
  }
  const { repos } = draft.deps;
  const readMany = {
    entity: (wanted: readonly string[]) => repos.entities.getMany(wanted),
    event: (wanted: readonly string[]) => repos.events.getMany(wanted),
    passage: (wanted: readonly string[]) => repos.passages.getMany(wanted),
    reading_path: (wanted: readonly string[]) => repos.readingPaths.getMany(wanted),
    featured_comparison: (wanted: readonly string[]) => repos.featuredComparisons.getMany(wanted),
  }[type];
  for (const id of missing) {
    draft.identities.set(keyOf(type, id), null);
  }
  for (const found of await readMany(missing)) {
    draft.identities.set(keyOf(type, found.id), found);
  }
}

/**
 * Reads ahead everything a batch of readiness changes looks at: the identity rows of the items
 * and, for an entity, its lifespan event (which follows it). A change of N items then costs a
 * few bulk reads, not N or 2N single ones.
 */
export async function preloadReadiness(
  draft: Draft,
  targets: readonly Pick<ReadinessChange, 'type' | 'id'>[],
): Promise<void> {
  const idsOf = (type: ReadinessChange['type']) =>
    targets.filter((target) => target.type === type).map((target) => target.id);
  for (const type of readinessTypeSchema.options) {
    await preloadIdentities(draft, type, idsOf(type));
  }
  const lifespans = idsOf('entity').flatMap((id) => {
    const found = draft.identities.get(keyOf('entity', id));
    return found !== null && found !== undefined && 'lifespan_event_id' in found
      ? [found.lifespan_event_id]
      : [];
  });
  await preloadIdentities(draft, 'event', lifespans);
}
