import { describe, expect, it } from 'vitest';

import { runCleanup } from './cleanup-run.mjs';

// 2026-12-05T12:00:00Z
const NOW = 1_796_472_000_000;
const OLD = '2026-10-01T00:00:00Z';
const PLAIN = {
  apply: false,
  olderThanDays: 7,
  pruneReleases: false,
  keepMonths: 24,
  keepRecent: 20,
};
const [FREE, ATTACHED, IN_TEXT, IN_ABOUT, VERIFIED, REJECTED] = [
  'free',
  'attached',
  'in-text',
  'in-about',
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
    row(IN_ABOUT, 'pending', `tmp/${IN_ABOUT}`),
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
      chain('contains', (column, value) => {
        state.filters.push(['contains', value]);
        state.column = String(column);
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
        // An event's text keeps its files in `body_refs`, a person's About in `about_refs`.
        const held =
          (table === 'event_versions' && state.column === 'body_refs' && ids[0] === IN_TEXT) ||
          (table === 'entity_versions' && state.column === 'about_refs' && ids[0] === IN_ABOUT);
        return { data: held ? [{ [state.column ?? '']: {} }] : [], error: null };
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
    const result = await runCleanup(db, PLAIN, output.io);
    expect(deletedRows).toEqual([]);
    expect(removedFiles).toEqual([]);
    expect(result.removed).toBe(0);
    expect(result.doomed.map((asset) => asset.id)).toEqual([FREE, REJECTED]);
    expect(output.lines.join('\n')).toContain('Dry run: nothing was deleted');
  });

  it('never selects a file an event attaches, or an event’s text or a person’s About refers to', async () => {
    const { db } = fakeDb();
    const { doomed } = await runCleanup(db, PLAIN, io().io);
    const ids = doomed.map((asset) => asset.id);
    expect(ids).not.toContain(ATTACHED);
    expect(ids).not.toContain(IN_TEXT);
    expect(ids).not.toContain(IN_ABOUT);
    expect(ids).not.toContain(VERIFIED);
  });

  it('with --apply deletes each selected file and then its row, and nothing else', async () => {
    const { db, deletedRows, removedFiles } = fakeDb();
    const result = await runCleanup(db, { ...PLAIN, apply: true }, io().io);
    expect(removedFiles).toEqual([`tmp/${FREE}`, `tmp/${REJECTED}`]);
    expect(deletedRows).toEqual([FREE, REJECTED]);
    expect(result.removed).toBe(2);
  });

  it('keeps a row whose file could not be deleted, and says so', async () => {
    const { db, deletedRows } = fakeDb({ storageError: true });
    const output = io();
    const result = await runCleanup(db, { ...PLAIN, apply: true }, output.io);
    expect(deletedRows).toEqual([]);
    expect(result.removed).toBe(0);
    expect(output.warnings).toHaveLength(2);
  });
});

/** A fake client for the release half: rows of `releases`, the live pointer, and the prune calls. */
function fakeReleases(options: { failFor?: string } = {}) {
  const releases = [1, 2, 3, 4].map((number) => ({
    id: `r${String(number)}`,
    number,
    created_at: '2024-01-01T00:00:00Z',
    published_at: '2024-01-01T00:00:00Z',
  }));
  const pruned: string[] = [];
  const db = {
    from(table: string) {
      const builder: Record<string, unknown> = {};
      for (const name of ['select', 'order', 'range', 'limit', 'neq', 'in', 'contains']) {
        builder[name] = () => builder;
      }
      builder.then = (resolve: (value: unknown) => void) => {
        resolve({
          data:
            table === 'releases'
              ? releases
              : table === 'site_state'
                ? [{ current_release_id: 'r4' }]
                : [],
          error: null,
        });
      };
      return builder;
    },
    rpc(name: string, args: { p_release_id: string }) {
      expect(name).toBe('tw_prune_release');
      if (args.p_release_id === options.failFor) {
        return Promise.resolve({ data: null, error: { message: 'refused' } });
      }
      pruned.push(args.p_release_id);
      return Promise.resolve({
        data: { number: 1, items: 3, components: 2, searchDocuments: 4, operations: 1 },
        error: null,
      });
    },
    storage: { from: () => ({ remove: () => Promise.resolve({ error: null }) }) },
  };
  return { db, pruned };
}

const ARGS = {
  apply: false,
  olderThanDays: 7,
  pruneReleases: true,
  keepMonths: 24,
  keepRecent: 2,
};

describe('pruning releases', () => {
  it('does nothing to releases unless asked', async () => {
    const { db, pruned } = fakeReleases();
    const result = await runCleanup(db, { ...ARGS, pruneReleases: false, apply: true }, io().io);
    expect(pruned).toEqual([]);
    expect(result.releases).toBeUndefined();
  });

  it('a dry run lists the releases outside the retention and prunes none', async () => {
    const { db, pruned } = fakeReleases();
    const output = io();
    const result = await runCleanup(db, ARGS, output.io);
    expect(pruned).toEqual([]);
    expect(result.releases?.doomed.map((release) => release.id)).toEqual(['r1', 'r2']);
    expect(output.lines.join('\n')).toContain('Would prune 2 release(s)');
    expect(output.lines.join('\n')).toContain('Dry run: nothing was pruned');
  });

  it('with --apply prunes each selected release, never the live or the most recent', async () => {
    const { db, pruned } = fakeReleases();
    const output = io();
    const result = await runCleanup(db, { ...ARGS, apply: true }, output.io);
    expect(pruned).toEqual(['r1', 'r2']);
    expect(result.releases?.removed).toBe(2);
    expect(output.lines.join('\n')).toContain('3 items, 2 result links, 4 search documents');
  });

  it('keeps a release the database refuses to prune, and says so', async () => {
    const { db, pruned } = fakeReleases({ failFor: 'r1' });
    const output = io();
    const result = await runCleanup(db, { ...ARGS, apply: true }, output.io);
    expect(pruned).toEqual(['r2']);
    expect(result.releases?.removed).toBe(1);
    expect(output.warnings).toHaveLength(1);
  });
});
