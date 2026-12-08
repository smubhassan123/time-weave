import 'server-only';

import { describe, expect, it } from 'vitest';

import type { Db } from '../db';
import { RepoError } from '../errors';
import { PAGE_SIZE } from '../outcome';

import { createMockClient, expectedQuery, respond, respondError } from './mock-client';

interface VersionRow {
  readonly revision: number;
}

interface VersionedRepo {
  getCurrent(id: string): Promise<unknown>;
  getCurrentMany(ids: readonly string[]): Promise<unknown>;
  getVersion(id: string, revision: number): Promise<unknown>;
  listVersions(id: string): Promise<unknown>;
  appendVersion(version: never): Promise<unknown>;
}

interface Contract<Repo extends VersionedRepo> {
  readonly create: (db: Db) => Repo;
  readonly versionTable: string;
  /** The database function that returns the current version of each of some items. */
  readonly currentFunction: string;
  /** The column of the version table that holds the identity id. */
  readonly keyColumn: string;
  /** A complete version row as the database returns it, for revision 2 of `key`. */
  readonly sample: (key: string, revision: number) => VersionRow;
}

/**
 * The checks every identity-plus-versions repository shares: "current" is read through the
 * table's `tw_current_*` function (one row per item, the revision the identity row records), and
 * never from the version table, versions are read newest first, a new revision is a plain insert, and a revision written twice
 * surfaces as a `conflict`.
 */
export function describeVersionedRepo<Repo extends VersionedRepo>(
  name: string,
  contract: Contract<Repo>,
): void {
  const { create, versionTable, currentFunction, keyColumn, sample } = contract;
  const calls = (...list: readonly (readonly [string, ...unknown[]])[]) =>
    expectedQuery(versionTable, ...list);

  describe(`${name}: versions`, () => {
    it('getCurrent asks for the current version of one item, and nothing else', async () => {
      const row = sample('k1', 3);
      const { db, queries, rpcs } = createMockClient(respond(row));
      expect(await create(db).getCurrent('k1')).toEqual(row);
      expect(rpcs).toEqual([{ fn: currentFunction, args: { p_ids: ['k1'] } }]);
      expect(queries).toEqual([]);
    });

    it('getCurrent returns null when there is no version', async () => {
      const { db } = createMockClient(respond(null));
      expect(await create(db).getCurrent('missing')).toBeNull();
    });

    it('getCurrentMany sends no request for no ids', async () => {
      const { db, queries, rpcs } = createMockClient();
      expect(await create(db).getCurrentMany([])).toEqual([]);
      expect(queries).toEqual([]);
      expect(rpcs).toEqual([]);
    });

    it('getCurrentMany asks once for the current version of every id and returns what it gets', async () => {
      const found = [sample('a', 2), sample('b', 4)];
      const { db, queries, rpcs } = createMockClient(respond(found));
      expect(await create(db).getCurrentMany(['a', 'b'])).toEqual(found);
      expect(rpcs).toEqual([{ fn: currentFunction, args: { p_ids: ['a', 'b'] } }]);
      expect(queries).toEqual([]);
    });

    it('getCurrentMany reads every page of a long answer', async () => {
      const page = Array.from({ length: PAGE_SIZE }, (_, n) => sample(`a${String(n)}`, 1));
      const { db, rpcs } = createMockClient(respond(page), respond([sample('z', 1)]));
      expect(await create(db).getCurrentMany(['a', 'z'])).toHaveLength(PAGE_SIZE + 1);
      expect(rpcs).toHaveLength(2);
    });

    it('getVersion reads one exact revision', async () => {
      const row = sample('k1', 2);
      const { db, queries } = createMockClient(respond(row));
      expect(await create(db).getVersion('k1', 2)).toEqual(row);
      expect(queries).toEqual([
        calls(['select'], ['eq', keyColumn, 'k1'], ['eq', 'revision', 2], ['maybeSingle']),
      ]);
    });

    it('listVersions reads every revision, newest first', async () => {
      const found = [sample('k1', 2), sample('k1', 1)];
      const { db, queries } = createMockClient(respond(found));
      expect(await create(db).listVersions('k1')).toEqual(found);
      expect(queries).toEqual([
        calls(
          ['select'],
          ['eq', keyColumn, 'k1'],
          ['order', 'revision', { ascending: false }],
          ['range', 0, 999],
        ),
      ]);
    });

    it('appendVersion inserts the row as given and returns what was stored', async () => {
      const row = sample('k1', 2);
      const { db, queries } = createMockClient(respond(row));
      expect(await create(db).appendVersion(row as never)).toEqual(row);
      expect(queries).toEqual([calls(['insert', row], ['select'], ['single'])]);
    });

    it('appendVersion reports a repeated revision as a conflict', async () => {
      const { db } = createMockClient(respondError('23505', 'duplicate key value'));
      const failure = create(db).appendVersion(sample('k1', 2) as never);
      await expect(failure).rejects.toBeInstanceOf(RepoError);
      await expect(failure).rejects.toMatchObject({
        kind: 'conflict',
        table: versionTable,
        operation: 'appendVersion',
        code: '23505',
      });
    });

    it('appendVersion reports a trigger refusal as immutable', async () => {
      const { db } = createMockClient(respondError('23001', 'append-only'));
      await expect(create(db).appendVersion(sample('k1', 2) as never)).rejects.toMatchObject({
        kind: 'immutable',
      });
    });
  });
}
