import { describe, expect, it } from 'vitest';

import { createArtifactRepo } from './artifacts';
import type { Db } from './db';

/** A client with only the part of Storage the repository uses, recording each upload. */
function storageClient(error: { message: string } | null) {
  const uploads: { bucket: string; key: string; body: unknown; options: unknown }[] = [];
  const db = {
    storage: {
      from: (bucket: string) => ({
        upload(key: string, body: unknown, options: unknown) {
          uploads.push({ bucket, key, body, options });
          return Promise.resolve({ data: null, error });
        },
      }),
    },
  } as unknown as Db;
  return { db, uploads };
}

describe('artifact repository', () => {
  it('putJson writes the JSON to the private attachments bucket, replacing an older copy', async () => {
    const { db, uploads } = storageClient(null);
    await createArtifactRepo(db).putJson('graphs/h1/n-k-s.json', { points: ['a'] });
    expect(uploads).toEqual([
      {
        bucket: 'attachments',
        key: 'graphs/h1/n-k-s.json',
        body: '{"points":["a"]}',
        options: { contentType: 'application/json', upsert: true },
      },
    ]);
  });

  it('putJson reports a failed upload as a database error that names the key', async () => {
    const { db } = storageClient({ message: 'bucket not found' });
    await expect(createArtifactRepo(db).putJson('graphs/x.json', {})).rejects.toMatchObject({
      kind: 'database',
      table: 'storage.attachments',
      operation: 'putJson',
      message: expect.stringContaining('graphs/x.json') as string,
    });
  });
});
