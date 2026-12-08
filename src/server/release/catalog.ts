import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import { RepoError } from '@/server/repo';
import type { TableRow } from '@/server/repo';
import type { EntityPlanVersion } from '@/server/repo/entities';
import type { EventPlanVersion } from '@/server/repo/events';
import type { PlacePlanVersion } from '@/server/repo/places';
import type { SourcePlanVersion } from '@/server/repo/sources';

import type { ItemType } from './types';

/** An identity row with its current version. */
export interface Entry<R, V> {
  readonly row: R;
  readonly version: V;
}

export type EntityEntry = Entry<TableRow<'entities'>, EntityPlanVersion>;
export type EventEntry = Entry<TableRow<'events'>, EventPlanVersion>;
export type SourceEntry = Entry<TableRow<'sources'>, SourcePlanVersion>;
export type PlaceEntry = Entry<TableRow<'places'>, PlacePlanVersion>;

/**
 * Every record of a kind, in any state, with its current version. The builder reads them all so
 * that a problem can say whether what a record points at is a draft, archived, or missing.
 */
export async function readEntries<R extends { readonly id: string }, V>(
  table: string,
  list: () => Promise<R[]>,
  currentMany: (ids: string[]) => Promise<V[]>,
  versionOwner: (version: V) => string,
): Promise<Map<string, Entry<R, V>>> {
  const rows = await list();
  const versions = new Map(
    (
      await inChunks(
        rows.map((row) => row.id),
        currentMany,
      )
    ).map((version) => [versionOwner(version), version]),
  );
  return new Map(
    rows.map((row) => {
      const version = versions.get(row.id);
      if (version === undefined) {
        throw new RepoError(
          'not_found',
          { table, operation: 'getCurrentMany' },
          `${row.id} has no version`,
        );
      }
      return [row.id, { row, version }];
    }),
  );
}

/** The kinds of record that other records point at. */
export type RefType = 'entity' | 'event' | 'source' | 'place';

const REF_TYPES: readonly string[] = ['entity', 'event', 'source', 'place'];

function isRefType(type: string): type is RefType {
  return REF_TYPES.includes(type);
}

/** Where a reference leads: into the release, or why not. */
export type RefStatus = 'in_release' | 'draft' | 'archived' | 'missing';

/** What a message says about a reference that does not lead into the release. */
export const REASON: Readonly<Record<Exclude<RefStatus, 'in_release'>, string>> = {
  draft: 'is a draft (mark it ready, or remove the reference)',
  archived: 'is archived',
  missing: 'does not exist',
};

/** What the builder knows about one record that others point at. */
export interface Known {
  readonly archived: boolean;
  /** Where an archived duplicate leads, so a message can say what to use instead. */
  readonly redirectTo: string | null;
  /** Its display name or title. */
  readonly name: string;
}

/**
 * The kinds of record that nothing points at, but that a message can name by their title (a
 * passage by its reference).
 */
export type TitledType = 'reading_path' | 'featured_comparison' | 'passage';

export interface References {
  readonly status: (type: RefType, id: string) => RefStatus;
  /** How a message names a record: `event “The Hijra”`, or `event <id>` when it is unknown. */
  readonly label: (type: ItemType | 'asset', id: string) => string;
  /** `label`, with a capital letter, to start a sentence. */
  readonly subject: (type: ItemType | 'asset', id: string) => string;
  /** A record's display name or title, whatever its state; `null` when it does not exist. */
  readonly name: (type: RefType, id: string) => string | null;
  /** The record an archived duplicate leads to, if any. */
  readonly redirectOf: (type: RefType, id: string) => string | null;
}

/**
 * `known` holds every record in any state, and `included` the ones the manifest holds, so a
 * record that is ready but left out can never read as present. `titles` names the paths and
 * comparisons and passages, which nothing refers to but which problems are about.
 */
export function createReferences(
  known: Readonly<Record<RefType, ReadonlyMap<string, Known>>>,
  included: Readonly<Record<RefType, ReadonlySet<string>>>,
  titles: Readonly<Record<TitledType, ReadonlyMap<string, string>>>,
): References {
  const label: References['label'] = (type, id) => {
    const noun = type.replace('_', ' ');
    const name = isRefType(type)
      ? known[type].get(id)?.name
      : type === 'reading_path' || type === 'featured_comparison' || type === 'passage'
        ? titles[type].get(id)
        : undefined;
    return name === undefined ? `${noun} ${id}` : `${noun} “${name}”`;
  };
  return {
    label,
    subject: (type, id) => {
      const text = label(type, id);
      return text.charAt(0).toUpperCase() + text.slice(1);
    },
    status(type, id) {
      const record = known[type].get(id);
      if (record === undefined) {
        return 'missing';
      }
      if (included[type].has(id)) {
        return 'in_release';
      }
      return record.archived ? 'archived' : 'draft';
    },
    name: (type, id) => known[type].get(id)?.name ?? null,
    redirectOf(type, id) {
      return known[type].get(id)?.redirectTo ?? null;
    },
  };
}
