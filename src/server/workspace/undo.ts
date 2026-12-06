import 'server-only';

import { isDeepStrictEqual } from 'node:util';

import type { z } from 'zod';

import { formatNumrange } from '@/server/codec/numrange';
import { RepoError, citationsOf } from '@/server/repo';
import type { TableRow } from '@/server/repo';
import { compareText } from '@/shared/helpers';
import { changedRecordSchema, readinessChangeSchema, undoRequestSchema } from '@/shared/model';
import type { ChangedRecord, Citation } from '@/shared/model';

import { archiveOne } from './archive';
import type { WorkspaceDeps } from './deps';
import {
  applyDraft,
  archiveStep,
  citesSources,
  createDraft,
  IDENTITY_TABLE,
  keyOf,
  readinessRow,
  readinessStep,
  refer,
  referAll,
  reject,
  VERSION_TABLE,
  writeVersion,
} from './draft';
import type { Draft, EditResult, VersionRow } from './draft';
import { WorkspaceEditError } from './errors';
import { claimTriple } from './operations';
import { preloadChanges, preloadReadiness } from './preload';

/**
 * Undo (plan 7.3): a new edit that puts back what an earlier edit changed, record by record.
 * It never deletes history.
 *
 * - A revised record gets a new revision that copies the revision before the one the edit
 *   wrote, children included.
 * - A created record is archived, and an unarchived one is archived again, with the redirect
 *   it had (same checks as any archive: nothing is cascaded).
 * - An archived record is unarchived, and its redirect is cleared.
 * - Readiness flags go back to what they were.
 *
 * It is refused, with every reason listed, when a later edit changed one of the records: the
 * author undoes the later edit first. "Changed" means its content or archive state differs
 * from what the edit wrote, so undoing two edits in turn, newest first, works. An edit that
 * was already undone cannot be undone twice; undoing the undo is how to redo.
 */

/** A version with everything that belongs to it, to copy forward or to compare. */
interface Snapshot {
  readonly row: VersionRow;
  readonly citations: readonly Citation[];
  readonly assets: readonly TableRow<'event_assets'>[];
  readonly items: readonly TableRow<'reading_path_items'>[];
  readonly links: readonly TableRow<'passage_links'>[];
}

async function snapshot(
  draft: Draft,
  type: ChangedRecord['type'],
  id: string,
  revision: number,
): Promise<Snapshot | null> {
  const { repos } = draft.deps;
  const row = await draft.access[type].version(id, revision);
  if (row === null) {
    return null;
  }
  const links = citesSources(type)
    ? await repos.sources.listLinksForTarget(type, id, revision)
    : [];
  return {
    row,
    citations: citationsOf(links),
    assets: type === 'event' ? await repos.events.listAssets(id, revision) : [],
    items: type === 'reading_path' ? await repos.readingPaths.listItems(id, revision) : [],
    links: type === 'passage' ? await repos.passages.listLinks(id, revision) : [],
  };
}

/** The content of a version, whatever its revision number or write time. */
function contentOf(version: Snapshot): unknown {
  const { revision: _revision, created_at: _createdAt, ...row } = version.row;
  return {
    row,
    citations: [...version.citations].sort((a, b) => compareText(a.sourceId, b.sourceId)),
    assets: version.assets.map(({ revision: _a, ...asset }) => asset),
    items: version.items.map(({ revision: _i, ...item }) => item),
    links: version.links.map(({ passage_revision: _p, created_at: _l, ...link }) => link),
  };
}

function readLog<T>(schema: z.ZodType<T>, value: unknown, editId: string, column: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new RepoError(
      'invalid_data',
      { table: 'workspace_edits', operation: 'undo' },
      `cannot read ${column} of edit ${editId}: ${parsed.error.message}`,
      { cause: parsed.error },
    );
  }
  return parsed.data;
}

/** Whether a record is as the edit left it: same archive state, same content. */
async function checkUnchanged(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id, revision } = change;
  const identity = await draft.access[type].identity(id);
  const current = await draft.access[type].current(id);
  if (identity === null || current === null) {
    reject(draft, 'not_found', type, id, 'no longer exists');
    return;
  }
  const wasArchivedByEdit = change.change === 'archived';
  if ((identity.archived_at !== null) !== wasArchivedByEdit) {
    reject(
      draft,
      'refused',
      type,
      id,
      `was ${wasArchivedByEdit ? 'unarchived' : 'archived'} after this edit: undo the later edit first`,
    );
    return;
  }
  if (current.revision === revision) {
    return;
  }
  const written = await snapshot(draft, type, id, revision);
  const latest = await snapshot(draft, type, id, current.revision);
  if (
    written === null ||
    latest === null ||
    !isDeepStrictEqual(contentOf(written), contentOf(latest))
  ) {
    reject(
      draft,
      'refused',
      type,
      id,
      `was changed after this edit (it is at revision ${String(current.revision)}): undo the later edit first`,
    );
  }
}

/** The source and the linked events of a passage version must still be there. */
async function referPassage(
  draft: Draft,
  version: TableRow<'passage_versions'>,
  links: readonly TableRow<'passage_links'>[],
): Promise<void> {
  if (version.source_id !== null) {
    await refer(draft, 'source', version.source_id, 'the source of the passage');
  }
  await referAll(
    draft,
    'event',
    links.map((link) => link.event_id),
    `an event linked to passage ${version.passage_id}`,
  );
}

/** What a restored version points at must still be there. */
async function referRestored(draft: Draft, type: ChangedRecord['type'], version: Snapshot) {
  const { row } = version;
  if ('participation_id' in row) {
    await refer(draft, 'entity', row.entity_id, 'the entity of the participation');
    await refer(draft, 'event', row.event_id, 'the event of the participation');
  } else if ('rule_id' in row) {
    await refer(draft, 'event', row.event_a_id, `an event of rule ${row.rule_id}`);
    if (row.event_b_id !== null) {
      await refer(draft, 'event', row.event_b_id, `an event of rule ${row.rule_id}`);
    }
  } else if ('passage_id' in row) {
    await referPassage(draft, row, version.links);
  } else if ('path_id' in row) {
    if (row.perspective_entity_id !== null) {
      await refer(draft, 'entity', row.perspective_entity_id, 'the perspective of the path');
    }
    for (const item of version.items) {
      await refer(draft, 'event', item.event_id, `the event of item ${item.item_id}`);
      if (item.perspective_entity_id !== null) {
        await refer(
          draft,
          'entity',
          item.perspective_entity_id,
          `the perspective of item ${item.item_id}`,
        );
      }
    }
  } else if ('entity_ids' in row) {
    await referAll(draft, 'entity', row.entity_ids, 'a life of the comparison');
  } else if ('display_class' in row && row.place_id !== null) {
    await refer(draft, 'place', row.place_id, `the place of ${type} ${row.event_id}`);
  }
}

/** A new revision that copies the one before the revision the edit wrote. */
async function restore(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id } = change;
  const before = await snapshot(draft, type, id, change.revision - 1);
  const current = await draft.access[type].current(id);
  if (before === null || current === null) {
    reject(
      draft,
      'not_found',
      type,
      id,
      `revision ${String(change.revision - 1)} no longer exists`,
    );
    return;
  }
  await referRestored(draft, type, before);
  const revision = current.revision + 1;
  const { created_at: _createdAt, ...row } = before.row;
  // A comparison's window is read as a bound object and written as the database's range text.
  const written =
    'view_window' in row && row.view_window !== null
      ? { ...row, view_window: formatNumrange(row.view_window) }
      : row;
  writeVersion(draft, {
    type,
    id,
    revision,
    change: 'restored',
    version: { op: 'insert', table: VERSION_TABLE[type], row: { ...written, revision } },
    citations: before.citations,
    assets: before.assets.map((asset) => ({ ...asset, revision })),
    items: before.items.map((item) => ({ ...item, revision })),
    links: before.links.map(({ created_at: _createdAt, ...link }) => ({
      ...link,
      passage_revision: revision,
    })),
  });
}

/**
 * Clears `archived_at` and the redirect, and keeps the redirect in the log entry so that undoing
 * this edit archives the record again with it. It must be possible to point at the record again.
 */
async function unarchive(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id, revision, redirectTo } = change;
  const identity = await draft.access[type].identity(id);
  const current = await draft.access[type].current(id);
  if (identity !== null && 'role_key' in identity) {
    await refer(draft, 'entity', identity.entity_id, 'the entity of the participation');
    await refer(draft, 'event', identity.event_id, 'the event of the participation');
    await claimTriple(draft, id, identity.entity_id, identity.event_id, identity.role_key);
  }
  if (current !== null && 'passage_id' in current) {
    await referPassage(
      draft,
      current,
      await draft.deps.repos.passages.listLinks(id, current.revision),
    );
  }
  if (current !== null && 'rule_id' in current) {
    await refer(draft, 'event', current.event_a_id, `an event of rule ${id}`);
    if (current.event_b_id !== null) {
      await refer(draft, 'event', current.event_b_id, `an event of rule ${id}`);
    }
  }
  if (type === 'entity') {
    draft.steps.push({
      op: 'update',
      table: 'entities',
      id,
      set: { archived_at: null, redirect_to_entity_id: null },
    });
  } else if (type === 'event') {
    draft.steps.push({
      op: 'update',
      table: 'events',
      id,
      set: { archived_at: null, redirect_to_event_id: null },
    });
  } else {
    draft.steps.push({ op: 'update', table: IDENTITY_TABLE[type], id, set: { archived_at: null } });
  }
  draft.changes.push({
    type,
    id,
    revision,
    change: 'unarchived',
    ...(redirectTo === undefined ? {} : { redirectTo }),
  });
}

async function archiveAgain(draft: Draft, change: ChangedRecord): Promise<void> {
  const { type, id, revision, redirectTo } = change;
  if (type === 'entity' || type === 'event') {
    await archiveOne(draft, type, id, redirectTo);
  } else {
    archiveStep(draft, type, id, revision);
  }
}

/**
 * Undoes the edit `editId`. Returns the new edit, whose `undoes_edit_id` is `editId`.
 * Changes are reversed newest first; archiving comes last, so it sees what the rest restores.
 */
export async function undoEdit(deps: WorkspaceDeps, input: unknown): Promise<EditResult> {
  const parsed = undoRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new WorkspaceEditError(
      'invalid',
      parsed.error.issues.map((issue) => ({
        type: 'edit',
        id: '',
        reason: `${issue.path.map(String).join('.')}: ${issue.message}`,
      })),
    );
  }
  const { editId } = parsed.data;
  const { workspaceEdits } = deps.repos;
  const edit = await workspaceEdits.get(editId);
  if (edit === null) {
    throw new WorkspaceEditError('not_found', [
      { type: 'edit', id: editId, reason: 'does not exist' },
    ]);
  }
  const undone = await workspaceEdits.findUndoOf(editId);
  if (undone !== null) {
    throw new WorkspaceEditError('refused', [
      {
        type: 'edit',
        id: editId,
        reason: `was already undone by edit ${undone.id}; undo that edit to redo it`,
      },
    ]);
  }

  const changes = [
    ...readLog(changedRecordSchema.array(), edit.changed_records, editId, 'changed_records'),
  ].reverse();
  const flags = [
    ...readLog(readinessChangeSchema.array(), edit.readiness_changes, editId, 'readiness_changes'),
  ].reverse();
  const draft = createDraft(deps);
  for (const change of changes) {
    draft.touched.add(keyOf(change.type, change.id));
  }
  await preloadChanges(draft, changes);
  for (const change of changes) {
    await checkUnchanged(draft, change);
  }
  await preloadReadiness(draft, flags);
  for (const flag of flags) {
    const found = await readinessRow(draft, flag.type, flag.id);
    if (found?.readiness !== flag.to) {
      reject(
        draft,
        'refused',
        flag.type,
        flag.id,
        'had its readiness changed after this edit: undo the later edit first',
      );
    } else {
      readinessStep(draft, flag.type, flag.id, found.readiness, flag.from);
    }
  }
  if (draft.failure !== null) {
    throw new WorkspaceEditError(draft.failure, draft.problems);
  }

  for (const change of changes) {
    if (change.change === 'revised' || change.change === 'restored') {
      await restore(draft, change);
    } else if (change.change === 'archived') {
      await unarchive(draft, change);
    }
  }
  for (const change of changes) {
    if (change.change === 'created' || change.change === 'unarchived') {
      await archiveAgain(draft, change);
    }
  }
  return applyDraft(draft, parsed.data.summary ?? `Undo: ${edit.summary}`, editId);
}
