import { describe, expect, it, vi } from 'vitest';

import { createArtifactRepo, createServiceRoleArtifactRepo } from './artifacts';
import type { Db } from './db';

const serviceRole = vi.hoisted(() => {
  const holder: { client: unknown } = { client: undefined };
  return holder;
});
vi.mock('@/server/supabase/service-role-client', () => ({
  serviceRoleClient: () => serviceRole.client,
}));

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

  it('createServiceRoleArtifactRepo writes through the service-role client', async () => {
    const { db, uploads } = storageClient(null);
    serviceRole.client = db;
    await createServiceRoleArtifactRepo().putJson('graphs/y.json', {});
    expect(uploads.map((upload) => upload.key)).toEqual(['graphs/y.json']);
  });
});
