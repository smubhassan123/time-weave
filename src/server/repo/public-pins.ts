import 'server-only';

import { FILTERS_PER_REQUEST, inChunks } from '@/server/helpers/in-chunks';

import type { Db } from './db';
import { listAll, rows } from './outcome';
import type { PublishedRelease } from './public-release';
import type { ReleaseItemType } from './releases';

/** The revision of each pinned item, by item id. An id the release does not pin is absent. */
export type Pins = ReadonlyMap<string, number>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The pinned revisions of these items: the first step of every public read (ADR 0004, rule 2).
 * Whatever a public query reads next is addressed by these (id, revision) pairs, so it can only
 * reach the revisions the release pins.
 */
export async function pinsOf(
  db: Db,
  release: PublishedRelease,
  itemType: ReleaseItemType,
  ids: readonly string[],
): Promise<Pins> {
  const found = await inChunks([...new Set(ids)], async (chunk) =>
    rows(
      await db
        .from('release_items')
        .select('item_id, revision')
        .eq('release_id', release.id)
        .eq('item_type', itemType)
        .in('item_id', chunk)
        .limit(chunk.length),
      { table: 'release_items', operation: 'pinsOf' },
    ),
  );
  return new Map(found.map((item) => [item.item_id, item.revision]));
}

/**
 * A PostgREST `or` filter for rows addressed by (id column, revision): `and(col.eq.a,revision.eq.2),…`.
 * Ids go into the filter text, so each must be a uuid.
 */
export function orPinned(idColumn: string, pins: readonly (readonly [string, number])[]): string {
  return pins
    .map(([id, revision]) => {
      if (!UUID.test(id)) {
        throw new RangeError(`${id} is not an id`);
      }
      return `and(${idColumn}.eq.${id},revision.eq.${String(revision)})`;
    })
    .join(',');
}

/** Reads the pins in chunks of pairs, which `orPinned` spells out in the URL (`inChunks`). */
export const inPinChunks = <R>(
  pins: Pins,
  read: (chunk: [string, number][]) => Promise<R[]>,
): Promise<R[]> => inChunks([...pins], read, FILTERS_PER_REQUEST);

/** Every pinned item of one type, for the few types the release lists whole (reading paths). */
export async function allPinsOf(
  db: Db,
  release: PublishedRelease,
  itemType: ReleaseItemType,
): Promise<Pins> {
  const found = await listAll(
    () =>
      db
        .from('release_items')
        .select('item_id, revision')
        .eq('release_id', release.id)
        .eq('item_type', itemType)
        .order('item_id'),
    { table: 'release_items', operation: 'allPinsOf' },
  );
  return new Map(found.map((item) => [item.item_id, item.revision]));
}
