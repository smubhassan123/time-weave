import { describe, expect, it } from 'vitest';

import { runCleanup } from './cleanup-run.mjs';

// 2026-12-05T12:00:00Z
const NOW = 1_796_472_000_000;
const OLD = '2026-10-01T00:00:00Z';
const [FREE, ATTACHED, IN_TEXT, VERIFIED, REJECTED] = [
  'free',
  'attached',
  'in-text',
  'verified',
  'rejected',
];

interface Row {
  id: string;
  status: string;
  storage_key: string;
  created_at: string;
  byte_size: number;
}
const row = (id: string, status: string, key: string): Row => ({
  id,
  status,
  storage_key: key,
  created_at: OLD,
  byte_size: 5,
});

/** A fake Supabase client: it answers the queries the run makes and records every delete. */
function fakeDb(options: { storageError?: boolean } = {}) {
  const assets = [
    row(FREE, 'pending', `tmp/${FREE}`),
    row(ATTACHED, 'pending', `tmp/${ATTACHED}`),
    row(IN_TEXT, 'pending', `tmp/${IN_TEXT}`),
    row(REJECTED, 'rejected', `tmp/${REJECTED}`),
    // The query asks for unverified rows only; the selection holds even if one came back.
    row(VERIFIED, 'verified', `assets/${VERIFIED}`),
  ];
  const deletedRows: string[] = [];
  const removedFiles: string[] = [];
  const db = {
    from(table: string) {
      const state: { filters: [string, unknown][]; deleting: boolean; column?: string } = {
        filters: [],
        deleting: false,
      };
      const builder: Record<string, unknown> = {};
      const chain = (name: string, apply?: (...args: unknown[]) => void) => {
        builder[name] = (...args: unknown[]) => {
          apply?.(...args);
          return builder;
        };
      };
      for (const name of ['select', 'neq', 'order', 'limit']) {
        chain(name);
      }
      chain('range');
      chain('in', (column, values) => {
        state.filters.push([String(column), values]);
      });
      chain('contains', (_column, value) => {
        state.filters.push(['contains', value]);
      });
      chain('delete', () => {
        state.deleting = true;
      });
      chain('eq', (_column, value) => {
        state.filters.push(['eq', value]);
      });
      const answer = (): unknown => {
        if (state.deleting) {
          const [, id] = state.filters.find(([name]) => name === 'eq') ?? [];
          deletedRows.push(String(id));
          return { data: null, error: null };
        }
        if (table === 'assets') {
          return { data: assets, error: null };
        }
        if (table === 'event_assets') {
          return { data: [{ asset_id: ATTACHED }], error: null };
        }
        const [, wanted] = state.filters.find(([name]) => name === 'contains') ?? [];
        const ids = (wanted as { assets: string[] } | undefined)?.assets ?? [];
        return {
          data: table === 'event_versions' && ids[0] === IN_TEXT ? [{ body_refs: {} }] : [],
          error: null,
        };
      };
      builder.then = (resolve: (value: unknown) => void) => {
        resolve(answer());
      };
      return builder;
    },
    storage: {
      from: () => ({
        remove: (keys: string[]) => {
          if (options.storageError === true) {
            return Promise.resolve({ error: { message: 'down' } });
          }
          removedFiles.push(...keys);
          return Promise.resolve({ error: null });
        },
      }),
    },
  };
  return { db, deletedRows, removedFiles };
}

const io = () => {
  const lines: string[] = [];
  const warnings: string[] = [];
  return {
    lines,
    warnings,
    io: {
      now: NOW,
      log: (message: string) => lines.push(message),
      warn: (message: string) => warnings.push(message),
    },
  };
};

describe('running cleanup', () => {
  it('a dry run deletes nothing, and says what it would delete', async () => {
    const { db, deletedRows, removedFiles } = fakeDb();
    const output = io();
    const result = await runCleanup(db, { apply: false, olderThanDays: 7 }, output.io);
    expect(deletedRows).toEqual([]);
    expect(removedFiles).toEqual([]);
    expect(result.removed).toBe(0);
    expect(result.doomed.map((asset) => asset.id)).toEqual([FREE, REJECTED]);
    expect(output.lines.join('\n')).toContain('Dry run: nothing was deleted');
  });

  it('never selects a file an event attaches, or a text refers to', async () => {
    const { db } = fakeDb();
    const { doomed } = await runCleanup(db, { apply: false, olderThanDays: 7 }, io().io);
    const ids = doomed.map((asset) => asset.id);
    expect(ids).not.toContain(ATTACHED);
    expect(ids).not.toContain(IN_TEXT);
    expect(ids).not.toContain(VERIFIED);
  });

  it('with --apply deletes each selected file and then its row, and nothing else', async () => {
    const { db, deletedRows, removedFiles } = fakeDb();
    const result = await runCleanup(db, { apply: true, olderThanDays: 7 }, io().io);
    expect(removedFiles).toEqual([`tmp/${FREE}`, `tmp/${REJECTED}`]);
    expect(deletedRows).toEqual([FREE, REJECTED]);
    expect(result.removed).toBe(2);
  });

  it('keeps a row whose file could not be deleted, and says so', async () => {
    const { db, deletedRows } = fakeDb({ storageError: true });
    const output = io();
    const result = await runCleanup(db, { apply: true, olderThanDays: 7 }, output.io);
    expect(deletedRows).toEqual([]);
    expect(result.removed).toBe(0);
    expect(output.warnings).toHaveLength(2);
  });
});
