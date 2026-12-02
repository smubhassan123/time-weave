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
function storageClient(error: { message: string } | null, stored = '{}') {
  const uploads: { bucket: string; key: string; body: unknown; options: unknown }[] = [];
  const downloads: { bucket: string; key: string }[] = [];
  const db = {
    storage: {
      from: (bucket: string) => ({
        download(key: string) {
          downloads.push({ bucket, key });
          return Promise.resolve(
            error === null ? { data: new Blob([stored]), error } : { data: null, error },
          );
        },
        upload(key: string, body: unknown, options: unknown) {
          uploads.push({ bucket, key, body, options });
          return Promise.resolve({ data: null, error });
        },
      }),
    },
  } as unknown as Db;
  return { db, uploads, downloads };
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

  it('getJson reads the object back from the private attachments bucket', async () => {
    const { db, downloads } = storageClient(null, '{"points":["a"]}');
    expect(await createArtifactRepo(db).getJson('graphs/h1/n-k-s.json')).toEqual({
      points: ['a'],
    });
    expect(downloads).toEqual([{ bucket: 'attachments', key: 'graphs/h1/n-k-s.json' }]);
  });

  it('getJson reports a missing object and text that is not JSON', async () => {
    const missing = storageClient({ message: 'Object not found' });
    await expect(createArtifactRepo(missing.db).getJson('graphs/x.json')).rejects.toMatchObject({
      kind: 'database',
      operation: 'getJson',
      message: expect.stringContaining('graphs/x.json') as string,
    });
    const broken = storageClient(null, 'not json');
    await expect(createArtifactRepo(broken.db).getJson('graphs/y.json')).rejects.toMatchObject({
      kind: 'invalid_data',
    });
  });

  it('createServiceRoleArtifactRepo writes through the service-role client', async () => {
    const { db, uploads } = storageClient(null);
    serviceRole.client = db;
    await createServiceRoleArtifactRepo().putJson('graphs/y.json', {});
    expect(uploads.map((upload) => upload.key)).toEqual(['graphs/y.json']);
  });
});
