import { describe, expect, it } from 'vitest';

import { sha256Hex } from '@/server/helpers/sha256-hex';
import { AppError } from '@/server/http';
import { drawingToSvg } from '@/shared/authoring';
import type { Drawing, UploadRequest } from '@/shared/model';

import { readAssetFile, readDrawing, saveDrawing, startUpload, verifyUpload } from './assets';
import { createMemoryAssets } from './testing/memory-assets';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const request = (bytes: Uint8Array, patch: Partial<UploadRequest> = {}): UploadRequest => ({
  mediaType: 'image/png',
  byteSize: bytes.length,
  sha256: sha256Hex(bytes),
  filename: 'trench.png',
  ...patch,
});

async function refusal(promise: Promise<unknown>): Promise<AppError> {
  const failure: unknown = await promise.then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(AppError);
  return failure as AppError;
}

/** An upload that has started and whose bytes have arrived at the temporary key. */
async function arrived(bytes: Uint8Array, patch: Partial<UploadRequest> = {}) {
  const memory = createMemoryAssets();
  const ticket = await startUpload(memory.deps, request(PNG, patch));
  memory.objects.set(`tmp/${ticket.assetId}`, bytes);
  return { ...memory, id: ticket.assetId };
}

describe('starting an upload', () => {
  it('names the object by the asset id and never by the file name', async () => {
    const memory = createMemoryAssets();
    const ticket = await startUpload(
      memory.deps,
      request(PNG, { filename: '../../assets/secret.png?x=<script>' }),
    );

    expect(ticket.assetId).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(ticket.uploadUrl).toBe(`https://storage.test/upload/tmp/${ticket.assetId}?token=t`);
    expect(memory.calls).toEqual([`url tmp/${ticket.assetId}`]);
    const row = memory.rows.get(ticket.assetId);
    expect(row).toMatchObject({
      storage_key: `tmp/${ticket.assetId}`,
      status: 'pending',
      media_type: 'image/png',
      // The name is kept to show the author, and appears in no key.
      original_filename: '../../assets/secret.png?x=<script>',
    });
    expect(row?.storage_key).not.toContain('secret');
  });

  it('gives two uploads of the same file two assets and two keys', async () => {
    const memory = createMemoryAssets();
    const a = await startUpload(memory.deps, request(PNG));
    const b = await startUpload(memory.deps, request(PNG));
    expect(a.assetId).not.toBe(b.assetId);
    expect([...memory.rows.values()].map((row) => row.storage_key)).toEqual([
      `tmp/${a.assetId}`,
      `tmp/${b.assetId}`,
    ]);
  });
});

describe('verifying an upload', () => {
  it('moves the file to its permanent key and verifies it with its checksum', async () => {
    const { deps, rows, objects, id } = await arrived(PNG);
    const { asset } = await verifyUpload(deps, id);

    expect(asset).toEqual({
      id,
      mediaType: 'image/png',
      byteSize: PNG.length,
      filename: 'trench.png',
      status: 'verified',
    });
    expect(rows.get(id)).toMatchObject({
      status: 'verified',
      storage_key: `assets/${id}`,
      content_hash: sha256Hex(PNG),
    });
    expect([...objects.keys()]).toEqual([`assets/${id}`]);
  });

  it('is harmless to ask twice', async () => {
    const { deps, calls, id } = await arrived(PNG);
    await verifyUpload(deps, id);
    const again = await verifyUpload(deps, id);
    expect(again.asset.status).toBe('verified');
    expect(calls.filter((call) => call.startsWith('move'))).toHaveLength(1);
  });

  it('rejects a file whose bytes are not the type it was declared as, and keeps it out of assets/', async () => {
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    const { deps, rows, objects, id } = await arrived(html, {
      byteSize: html.length,
      sha256: sha256Hex(html),
    });
    const failure = await refusal(verifyUpload(deps, id));
    expect(failure.code).toBe('unprocessable');
    expect(failure.message).toContain('not a image/png');
    expect(rows.get(id)?.status).toBe('rejected');
    expect([...objects.keys()]).toEqual([`tmp/${id}`]);
  });

  it('rejects an SVG sent as a file, whatever it says it is', async () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    const { deps, rows, id } = await arrived(svg, {
      byteSize: svg.length,
      sha256: sha256Hex(svg),
    });
    await refusal(verifyUpload(deps, id));
    expect(rows.get(id)?.status).toBe('rejected');
  });

  it('rejects a file of another size than declared', async () => {
    const { deps, rows, id } = await arrived(PNG, { byteSize: PNG.length + 1 });
    expect((await refusal(verifyUpload(deps, id))).message).toContain('bytes, not the');
    expect(rows.get(id)?.status).toBe('rejected');
  });

  it('rejects a file whose checksum is not the one it was sent with', async () => {
    const changed = Uint8Array.from([...PNG.slice(0, -1), 99]);
    const { deps, rows, id } = await arrived(changed);
    expect((await refusal(verifyUpload(deps, id))).message).toContain('checksum');
    expect(rows.get(id)?.status).toBe('rejected');
  });

  it('does not reject an upload whose file has not arrived yet, so it can be verified once it has', async () => {
    const memory = createMemoryAssets();
    const { assetId } = await startUpload(memory.deps, request(PNG));
    expect((await refusal(verifyUpload(memory.deps, assetId))).message).toContain('not arrived');
    expect(memory.rows.get(assetId)?.status).toBe('pending');
    memory.objects.set(`tmp/${assetId}`, PNG);
    expect((await verifyUpload(memory.deps, assetId)).asset.status).toBe('verified');
  });

  it('never verifies a rejected upload, and knows no asset it did not make', async () => {
    const { deps, id } = await arrived(Uint8Array.from([1, 2, 3]), { byteSize: 3 });
    await refusal(verifyUpload(deps, id));
    expect((await refusal(verifyUpload(deps, id))).message).toContain('rejected');
    expect((await refusal(verifyUpload(deps, crypto.randomUUID()))).code).toBe('not_found');
  });
});

describe('drawings', () => {
  const drawing: Drawing = {
    strokes: [
      {
        color: 'rubric',
        points: [
          [1, 2],
          [30, 40],
        ],
      },
    ],
  };

  it('are saved as SVG assets the server built, verified like any upload', async () => {
    const memory = createMemoryAssets();
    const { asset } = await saveDrawing(memory.deps, drawing);

    expect(asset).toMatchObject({ mediaType: 'image/svg+xml', status: 'verified' });
    const stored = memory.objects.get(`assets/${asset.id}`);
    expect(new TextDecoder().decode(stored)).toBe(drawingToSvg(drawing));
    expect(memory.rows.get(asset.id)?.content_hash).toBe(sha256Hex(stored ?? new Uint8Array()));
  });

  it('can be read back to be edited, and an edit is another asset', async () => {
    const memory = createMemoryAssets();
    const first = (await saveDrawing(memory.deps, drawing)).asset;
    expect(await readDrawing(memory.deps, first.id)).toEqual({ drawing });
    const second = (await saveDrawing(memory.deps, drawing)).asset;
    expect(second.id).not.toBe(first.id);
    expect(memory.rows.get(first.id)?.status).toBe('verified');
  });

  it('are the only files that have strokes to read', async () => {
    const { deps, id } = await arrived(PNG);
    await verifyUpload(deps, id);
    expect((await refusal(readDrawing(deps, id))).code).toBe('unprocessable');
  });
});

describe('reading a file for the editor', () => {
  it('serves a verified file with its type, and nothing that is still an upload', async () => {
    const { deps, id } = await arrived(PNG);
    expect((await refusal(readAssetFile(deps, id))).code).toBe('not_found');
    await verifyUpload(deps, id);
    expect(await readAssetFile(deps, id)).toEqual({ bytes: PNG, mediaType: 'image/png' });
  });
});
