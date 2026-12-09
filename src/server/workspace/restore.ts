import 'server-only';

import { isDeepStrictEqual } from 'node:util';

import { formatNumrange } from '@/server/codec/numrange';
import { citationsOf } from '@/server/repo';
import type { TableRow } from '@/server/repo';
import { compareText } from '@/shared/helpers';
import type { ChangedRecord, Citation } from '@/shared/model';

import {
  citesSources,
  IDENTITY_TABLE,
  refer,
  referAll,
  referCitations,
  reject,
  VERSION_TABLE,
  writeVersion,
} from './draft';
import type { Draft, VersionRow } from './draft';
import { roleOf } from './lookups';
import { claimTriple } from './operations';

/**
 * Putting back what an earlier version held, for Undo (plan 7.3) and for discarding changes
 * (M83): a new revision that copies an earlier one with everything that belongs to it, and the
 * unarchiving of a record. Both write through the draft like any other operation, so the same
 * checks apply and nothing is written until the edit is applied.
 */

/** A version with everything that belongs to it, to copy forward or to compare. */
export interface Snapshot {
  readonly row: VersionRow;
  readonly citations: readonly Citation[];
  readonly assets: readonly TableRow<'event_assets'>[];
  readonly items: readonly TableRow<'reading_path_items'>[];
  readonly links: readonly TableRow<'passage_links'>[];
}

export async function snapshot(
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
export function contentOf(version: Snapshot) {
  const { revision: _revision, created_at: _createdAt, ...row } = version.row;
  return {
    row,
    citations: [...version.citations].sort((a, b) => compareText(a.sourceId, b.sourceId)),
    assets: version.assets.map(({ revision: _a, ...asset }) => asset),
    items: version.items.map(({ revision: _i, ...item }) => item),
    links: version.links.map(({ passage_revision: _p, created_at: _l, ...link }) => link),
  };
}

/** Whether two versions hold the same content. */
export const sameContent = (a: Snapshot, b: Snapshot): boolean =>
  isDeepStrictEqual(contentOf(a), contentOf(b));

/**
 * What differs between two versions of one record: the columns of the version row, and
 * `citations`, `assets`, `items` or `links` when what belongs to the version differs.
 */
export function differences(a: Snapshot, b: Snapshot): string[] {
  const [before, after] = [contentOf(a), contentOf(b)];
  const columns = Object.keys({ ...before.row, ...after.row }).filter(
    (column) =>
      !isDeepStrictEqual(
        (before.row as Record<string, unknown>)[column],
        (after.row as Record<string, unknown>)[column],
      ),
  );
  const belonging = (['citations', 'assets', 'items', 'links'] as const).filter(
    (part) => !isDeepStrictEqual(before[part], after[part]),
  );
  return [...columns, ...belonging];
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

/** What a restored version points at must still be there, as a save of it would check. */
async function referRestored(draft: Draft, type: ChangedRecord['type'], version: Snapshot) {
  const { row } = version;
  await referCitations(draft, version.citations);
  if ('participation_id' in row) {
    await refer(draft, 'entity', row.entity_id, 'the entity of the participation');
    await refer(draft, 'event', row.event_id, 'the event of the participation');
    if ((await roleOf(draft, row.role_key)) === null) {
      reject(
        draft,
        'invalid',
        'role',
        row.role_key,
        `does not exist (participation ${row.participation_id})`,
      );
    }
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

/**
 * A new revision of a record that copies its revision `from`, children included. It is refused,
 * with the reason, when `from` is gone or what it points at is gone or archived.
 */
export async function copyForward(
  draft: Draft,
  type: ChangedRecord['type'],
  id: string,
  from: number,
): Promise<void> {
  const before = await snapshot(draft, type, id, from);
  const current = await draft.access[type].current(id);
  if (before === null || current === null) {
    reject(draft, 'not_found', type, id, `revision ${String(from)} no longer exists`);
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
export async function unarchive(draft: Draft, change: ChangedRecord): Promise<void> {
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
