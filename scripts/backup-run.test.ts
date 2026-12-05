import { describe, expect, it } from 'vitest';

import { backupObjects, listObjectKeys, restoreObjects } from './backup-run.mjs';

interface Entry {
  name: string;
  id: string | null;
}
const file = (name: string): Entry => ({ name, id: `id-${name}` });
const folder = (name: string): Entry => ({ name, id: null });

/** A fake Storage with folders: `tree` maps a prefix ('' or 'assets/') to its entries. */
function fakeDb(
  tree: Record<string, Entry[]>,
  contents: Record<string, string>,
  options: { failDownload?: string } = {},
) {
  const listed: string[] = [];
  const db = {
    storage: {
      from: () => ({
        list: (prefix: string, { limit, offset }: { limit: number; offset: number }) => {
          listed.push(prefix);
          return Promise.resolve({
            data: (tree[prefix] ?? []).slice(offset, offset + limit),
            error: null,
          });
        },
        download: (key: string) =>
          key === options.failDownload
            ? Promise.resolve({ data: null, error: { message: 'gone' } })
            : Promise.resolve({
                data: new Blob([contents[key] ?? '']),
                error: null,
              }),
      }),
    },
  };
  return { db, listed };
}

const TREE = {
  '': [folder('assets'), folder('tmp'), file('stray')],
  'assets/': [file('a1'), file('a2')],
  'tmp/': [file('t1')],
};
const CONTENTS = { 'assets/a1': 'one', 'assets/a2': 'twotwo', 'tmp/t1': 'x', stray: 'y' };

describe('listObjectKeys', () => {
  it('follows folders and returns every object key', async () => {
    const { db } = fakeDb(TREE, CONTENTS);
    expect((await listObjectKeys(db)).sort()).toEqual([
      'assets/a1',
      'assets/a2',
      'stray',
      'tmp/t1',
    ]);
  });

  it('reads a folder a page at a time', async () => {
    const many = Array.from({ length: 1500 }, (_, index) => file(`f${String(index)}`));
    const { db } = fakeDb({ '': many }, {});
    expect(await listObjectKeys(db)).toHaveLength(1500);
  });

  it('reports a listing that fails', async () => {
    const db = {
      storage: {
        from: () => ({ list: () => Promise.resolve({ data: null, error: { message: 'down' } }) }),
      },
    };
    await expect(listObjectKeys(db)).rejects.toThrow('listing the bucket: down');
  });
});

describe('backupObjects', () => {
  it('writes every object under its key and counts the bytes', async () => {
    const { db } = fakeDb(TREE, CONTENTS);
    const written = new Map<string, string>();
    const logs: string[] = [];
    const result = await backupObjects(db, {
      writeObject: (path, content) => {
        written.set(path, new TextDecoder().decode(content));
      },
      log: (message) => logs.push(message),
      warn: () => undefined,
    });
    expect(Object.fromEntries(written)).toEqual({
      'attachments/assets/a1': 'one',
      'attachments/assets/a2': 'twotwo',
      'attachments/stray': 'y',
      'attachments/tmp/t1': 'x',
    });
    expect(result).toEqual({ count: 4, bytes: 3 + 6 + 1 + 1, skipped: [] });
    expect(logs).toEqual(['Downloaded 4 object(s), 11 bytes.']);
  });

  it('stops when a download fails, so a backup never silently lacks a file', async () => {
    const { db } = fakeDb(TREE, CONTENTS, { failDownload: 'assets/a2' });
    await expect(
      backupObjects(db, {
        writeObject: () => undefined,
        log: () => undefined,
        warn: () => undefined,
      }),
    ).rejects.toThrow('downloading assets/a2: gone');
  });

  it('skips and reports a key that cannot be a safe file name', async () => {
    const { db } = fakeDb({ '': [file('..')] }, {});
    const warnings: string[] = [];
    const result = await backupObjects(db, {
      writeObject: () => {
        throw new Error('must not write');
      },
      log: () => undefined,
      warn: (message) => warnings.push(message),
    });
    expect(result).toEqual({ count: 0, bytes: 0, skipped: ['..'] });
    expect(warnings).toHaveLength(1);
  });
});

describe('restoreObjects', () => {
  function uploadingDb(failOn?: string) {
    const uploaded: { key: string; type: string; upsert: boolean; text: string }[] = [];
    const db = {
      storage: {
        from: () => ({
          upload: (
            key: string,
            content: Uint8Array,
            options: { contentType: string; upsert: boolean },
          ) => {
            if (key === failOn) {
              return Promise.resolve({ error: { message: 'full' } });
            }
            uploaded.push({
              key,
              type: options.contentType,
              upsert: options.upsert,
              text: new TextDecoder().decode(content),
            });
            return Promise.resolve({ error: null });
          },
        }),
      },
    };
    return { db, uploaded };
  }
  const bytes = (text: string) => new TextEncoder().encode(text);

  it('uploads every key with its bytes, replacing an object already there', async () => {
    const { db, uploaded } = uploadingDb();
    const logs: string[] = [];
    const result = await restoreObjects(db, {
      keys: ['assets/a1', 'graphs/h/1-1-1.json'],
      readObject: (key) => bytes(`bytes of ${key}`),
      log: (message) => logs.push(message),
    });
    expect(uploaded).toEqual([
      {
        key: 'assets/a1',
        type: 'application/octet-stream',
        upsert: true,
        text: 'bytes of assets/a1',
      },
      {
        key: 'graphs/h/1-1-1.json',
        type: 'application/json',
        upsert: true,
        text: 'bytes of graphs/h/1-1-1.json',
      },
    ]);
    expect(result.count).toBe(2);
    expect(logs).toHaveLength(1);
  });

  it('stops at an upload that fails', async () => {
    const { db } = uploadingDb('assets/a2');
    await expect(
      restoreObjects(db, {
        keys: ['assets/a1', 'assets/a2'],
        readObject: () => bytes('x'),
        log: () => undefined,
      }),
    ).rejects.toThrow('uploading assets/a2: full');
  });
});
