import 'server-only';

import { describe, expect, it } from 'vitest';

import type { Db } from '../db';
import { RepoError } from '../errors';

import { createMockClient, expectedQuery, respond, respondError } from './mock-client';

/** The derived text columns that M75 drops: the plan never reads them. */
export const DROPPED_COLUMNS = [
  'body_text',
  'body_search',
  'about_text',
  'about_search',
  'note_text',
  'note_search',
  'narrative_search',
];

interface VersionRow {
  readonly revision: number;
}

interface VersionedRepo {
  getCurrent(id: string): Promise<unknown>;
  getCurrentMany(ids: readonly string[]): Promise<unknown>;
  getCurrentManyForPlan(ids: readonly string[]): Promise<unknown>;
  getVersion(id: string, revision: number): Promise<unknown>;
  listVersions(id: string): Promise<unknown>;
  appendVersion(version: never): Promise<unknown>;
}

interface Contract<Repo extends VersionedRepo> {
  readonly create: (db: Db) => Repo;
  readonly versionTable: string;
  /** The column of the version table that holds the identity id. */
  readonly keyColumn: string;
  /** The select list `getCurrentManyForPlan` asks for: the columns the release plan reads. */
  readonly planColumns: string;
  /** A complete version row as the database returns it, for revision 2 of `key`. */
  readonly sample: (key: string, revision: number) => VersionRow;
}

/**
 * The checks every identity-plus-versions repository shares: "current" is the highest revision,
 * versions are read newest first, a new revision is a plain insert, and a revision written twice
 * surfaces as a `conflict`.
 */
export function describeVersionedRepo<Repo extends VersionedRepo>(
  name: string,
  contract: Contract<Repo>,
): void {
  const { create, versionTable, keyColumn, sample, planColumns } = contract;
  const calls = (...list: readonly (readonly [string, ...unknown[]])[]) =>
    expectedQuery(versionTable, ...list);

  describe(`${name}: versions`, () => {
    it('getCurrent asks for the highest revision only', async () => {
      const row = sample('k1', 3);
      const { db, queries } = createMockClient(respond(row));
      expect(await create(db).getCurrent('k1')).toEqual(row);
      expect(queries).toEqual([
        calls(
          ['select'],
          ['eq', keyColumn, 'k1'],
          ['order', 'revision', { ascending: false }],
          ['limit', 1],
          ['maybeSingle'],
        ),
      ]);
    });

    it('getCurrent returns null when there is no version', async () => {
      const { db } = createMockClient(respond(null));
      expect(await create(db).getCurrent('missing')).toBeNull();
    });

    it('getCurrentMany sends no request for no ids', async () => {
      const { db, queries } = createMockClient();
      expect(await create(db).getCurrentMany([])).toEqual([]);
      expect(queries).toEqual([]);
    });

    it('getCurrentMany keeps the highest revision of each id', async () => {
      const found = [sample('a', 2), sample('a', 1), sample('b', 4), sample('b', 3)];
      const { db, queries } = createMockClient(respond(found));
      expect(await create(db).getCurrentMany(['a', 'b'])).toEqual([sample('a', 2), sample('b', 4)]);
      expect(queries).toEqual([
        calls(
          ['select'],
          ['in', keyColumn, ['a', 'b']],
          ['order', keyColumn],
          ['order', 'revision', { ascending: false }],
          ['range', 0, 999],
        ),
      ]);
    });

    it('getCurrentManyForPlan asks for the named plan columns only, with the same current revisions', async () => {
      const found = [sample('a', 2), sample('a', 1), sample('b', 4), sample('b', 3)];
      const { db, queries } = createMockClient(respond(found));
      expect(await create(db).getCurrentManyForPlan(['a', 'b'])).toEqual([
        sample('a', 2),
        sample('b', 4),
      ]);
      expect(queries).toEqual([
        calls(
          ['select', planColumns],
          ['in', keyColumn, ['a', 'b']],
          ['order', keyColumn],
          ['order', 'revision', { ascending: false }],
          ['range', 0, 999],
        ),
      ]);
      // Never every column, and never a derived text column a parallel change drops (M75).
      const columns = planColumns.split(',');
      expect(columns).not.toContain('*');
      expect(columns).toEqual(expect.arrayContaining([keyColumn, 'revision']));
      for (const dropped of DROPPED_COLUMNS) {
        expect(columns).not.toContain(dropped);
      }
    });

    it('getCurrentManyForPlan sends no request for no ids', async () => {
      const { db, queries } = createMockClient();
      expect(await create(db).getCurrentManyForPlan([])).toEqual([]);
      expect(queries).toEqual([]);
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
