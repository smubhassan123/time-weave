import { PostgrestError } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { fromPostgrest, kindOfCode, RepoError } from './errors';
import { done, listAll, maybeRow, PAGE_SIZE, row } from './outcome';
import { createMockClient, respond, respondError } from './testing/mock-client';

const context = { table: 'things', operation: 'probe' };

describe('kindOfCode', () => {
  it.each([
    ['PGRST116', 'not_found'],
    ['23505', 'conflict'],
    ['23503', 'reference'],
    ['23001', 'immutable'],
    ['42501', 'forbidden'],
    ['23502', 'invalid'],
    ['23514', 'invalid'],
    ['22P02', 'invalid'],
    ['08006', 'database'],
    ['XX000', 'database'],
  ] as const)('maps %s to %s', (code, kind) => {
    expect(kindOfCode(code)).toBe(kind);
  });
});

describe('fromPostgrest', () => {
  it('keeps the code, the message, and the original error', () => {
    const original = new PostgrestError({
      code: '23505',
      message: 'duplicate key',
      details: 'Key exists',
      hint: '',
    });
    const error = fromPostgrest(original, context);
    expect(error).toBeInstanceOf(RepoError);
    expect(error.kind).toBe('conflict');
    expect(error.table).toBe('things');
    expect(error.operation).toBe('probe');
    expect(error.code).toBe('23505');
    expect(error.message).toBe('things.probe: duplicate key (Key exists)');
    expect(error.cause).toBe(original);
  });

  it('treats an error with no code (a failed fetch) as a database error', () => {
    const error = fromPostgrest(
      new PostgrestError({ code: '', message: 'fetch failed', details: '', hint: '' }),
      context,
    );
    expect(error.kind).toBe('database');
    expect(error.code).toBeNull();
  });
});

describe('outcome helpers', () => {
  it('row throws not_found for a missing row, and rethrows database errors', () => {
    expect(() => row({ data: null, error: null }, context)).toThrow(RepoError);
    expect(() => row({ data: null, error: null }, context)).toThrow(/no matching row/);
    const failure = respondError('42501');
    expect(() => row(failure, context)).toThrow(/boom/);
    try {
      row(failure, context);
    } catch (error) {
      expect(error).toBeInstanceOf(RepoError);
      expect((error as RepoError).kind).toBe('forbidden');
    }
  });

  it('maybeRow returns null for a missing row but still throws on errors', () => {
    expect(maybeRow({ data: null, error: null }, context)).toBeNull();
    expect(maybeRow({ data: { id: 1 }, error: null }, context)).toEqual({ id: 1 });
    expect(() => maybeRow(respondError('23505'), context)).toThrow(RepoError);
  });

  it('done throws only when there is an error', () => {
    expect(() => {
      done({ error: null }, context);
    }).not.toThrow();
    expect(() => {
      done(respondError('23503'), context);
    }).toThrow(RepoError);
  });
});

describe('listAll', () => {
  it('reads one page when it is short', async () => {
    const { db, queries } = createMockClient(respond([{ id: 1 }, { id: 2 }]));
    const found = await listAll(() => db.from('roles').select().order('key'), context);
    expect(found).toEqual([{ id: 1 }, { id: 2 }]);
    expect(queries).toHaveLength(1);
    expect(queries[0]?.calls.at(-1)).toEqual({ method: 'range', args: [0, PAGE_SIZE - 1] });
  });

  it('keeps reading until a short page, so a long list is never cut off', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, index) => ({ id: index }));
    const { db, queries } = createMockClient(respond(full), respond(full), respond([{ id: -1 }]));
    const found = await listAll(() => db.from('roles').select().order('key'), context);
    expect(found).toHaveLength(2 * PAGE_SIZE + 1);
    expect(queries.map((query) => query.calls.at(-1))).toEqual([
      { method: 'range', args: [0, PAGE_SIZE - 1] },
      { method: 'range', args: [PAGE_SIZE, 2 * PAGE_SIZE - 1] },
      { method: 'range', args: [2 * PAGE_SIZE, 3 * PAGE_SIZE - 1] },
    ]);
  });

  it('treats no rows as an empty list and throws on an error', async () => {
    const empty = createMockClient(respond(null));
    expect(await listAll(() => empty.db.from('roles').select(), context)).toEqual([]);
    const failing = createMockClient(respondError('42501'));
    await expect(listAll(() => failing.db.from('roles').select(), context)).rejects.toMatchObject({
      kind: 'forbidden',
    });
  });
});
