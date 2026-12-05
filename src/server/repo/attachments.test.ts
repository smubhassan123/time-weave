import { describe, expect, it, vi } from 'vitest';

import {
  assetKey,
  createAttachmentRepo,
  createServiceRoleAttachmentRepo,
  tmpKey,
} from './attachments';
import type { Db } from './db';

const serviceRole = vi.hoisted(() => {
  const holder: { client: unknown } = { client: undefined };
  return holder;
});
vi.mock('@/server/supabase/service-role-client', () => ({
  serviceRoleClient: () => serviceRole.client,
}));

type Failure = { message: string } | null;

/** A client with only the part of Storage the repository uses, recording each call. */
function storageClient(error: Failure, stored = 'bytes') {
  const calls: { bucket: string; method: string; args: unknown[] }[] = [];
  const answer = (data: unknown) =>
    Promise.resolve(error === null ? { data, error } : { data: null, error });
  const db = {
    storage: {
      from: (bucket: string) => ({
        createSignedUploadUrl(...args: unknown[]) {
          calls.push({ bucket, method: 'createSignedUploadUrl', args });
          return answer({ signedUrl: 'https://x.test/upload?token=t', token: 't', path: args[0] });
        },
        download(...args: unknown[]) {
          calls.push({ bucket, method: 'download', args });
          return answer(new Blob([stored]));
        },
        upload(...args: unknown[]) {
          calls.push({ bucket, method: 'upload', args });
          return answer({ path: args[0] });
        },
        exists(...args: unknown[]) {
          calls.push({ bucket, method: 'exists', args });
          return answer(stored !== '');
        },
        move(...args: unknown[]) {
          calls.push({ bucket, method: 'move', args });
          return answer({ message: 'Successfully moved' });
        },
      }),
    },
  } as unknown as Db;
  return { db, calls };
}

describe('object keys', () => {
  it('are made from the asset id alone: a file name can never be part of one', () => {
    const id = '0b9e6f3a-1d2c-4f5e-8a7b-6c5d4e3f2a1b';
    expect(tmpKey(id)).toBe(`tmp/${id}`);
    expect(assetKey(id)).toBe(`assets/${id}`);
    // The only input is the id, so `../../etc/passwd.png` has nowhere to go.
    expect(tmpKey.length).toBe(1);
    expect(assetKey.length).toBe(1);
  });
});

describe('attachment repository', () => {
  it('createUploadUrl asks Storage for a signed URL of the key in the private bucket', async () => {
    const { db, calls } = storageClient(null);
    expect(await createAttachmentRepo(db).createUploadUrl('tmp/a1')).toBe(
      'https://x.test/upload?token=t',
    );
    expect(calls).toEqual([
      { bucket: 'attachments', method: 'createSignedUploadUrl', args: ['tmp/a1'] },
    ]);
  });

  it('download returns the bytes of the object', async () => {
    const { db } = storageClient(null, 'abc');
    expect(await createAttachmentRepo(db).download('tmp/a1')).toEqual(new Uint8Array([97, 98, 99]));
  });

  it('download answers null for an object that is not there, and fails for anything else', async () => {
    const missing = storageClient({ message: 'Object not found' });
    expect(await createAttachmentRepo(missing.db).download('tmp/a1')).toBeNull();
    const broken = storageClient({ message: 'connection reset' });
    await expect(createAttachmentRepo(broken.db).download('tmp/a1')).rejects.toMatchObject({
      kind: 'database',
    });
  });

  it('exists asks the bucket whether the key holds an object', async () => {
    const present = storageClient(null, 'abc');
    expect(await createAttachmentRepo(present.db).exists('assets/a1')).toBe(true);
    expect(present.calls).toEqual([
      { bucket: 'attachments', method: 'exists', args: ['assets/a1'] },
    ]);
    expect(await createAttachmentRepo(storageClient(null, '').db).exists('assets/a1')).toBe(false);
  });

  it('put writes a new object and never replaces one', async () => {
    const { db, calls } = storageClient(null);
    await createAttachmentRepo(db).put('tmp/a1', new Uint8Array([1]), 'image/svg+xml');
    expect(calls[0]).toMatchObject({
      method: 'upload',
      args: ['tmp/a1', new Uint8Array([1]), { contentType: 'image/svg+xml', upsert: false }],
    });
  });

  it('move renames an object within the bucket', async () => {
    const { db, calls } = storageClient(null);
    await createAttachmentRepo(db).move('tmp/a1', 'assets/a1');
    expect(calls).toEqual([
      { bucket: 'attachments', method: 'move', args: ['tmp/a1', 'assets/a1'] },
    ]);
  });

  it('reports each failure as a database error that names the object', async () => {
    const { db } = storageClient({ message: 'Bucket is down' });
    const repo = createAttachmentRepo(db);
    for (const [operation, run] of [
      ['createUploadUrl', () => repo.createUploadUrl('tmp/a1')],
      ['download', () => repo.download('tmp/a1')],
      ['exists', () => repo.exists('tmp/a1')],
      ['put', () => repo.put('tmp/a1', new Uint8Array(), 'image/png')],
      ['move', () => repo.move('tmp/a1', 'assets/a1')],
    ] as const) {
      await expect(run()).rejects.toMatchObject({
        kind: 'database',
        table: 'storage.attachments',
        operation,
        message: expect.stringContaining('tmp/a1') as string,
      });
    }
  });

  it('is made over the service-role client for a caller that holds none', async () => {
    const { db, calls } = storageClient(null);
    serviceRole.client = db;
    await createServiceRoleAttachmentRepo().download('tmp/a1');
    expect(calls).toHaveLength(1);
  });
});
