import { afterEach, describe, expect, it, vi } from 'vitest';

import { uploadFile, uploadMediaTypeOf } from './upload-file';

const ASSET = '00000000-0000-4000-8000-0000000000a1';

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

const summary = {
  id: ASSET,
  mediaType: 'image/png',
  byteSize: 3,
  filename: 'map.png',
  status: 'verified',
};

function png(name = 'map.png'): File {
  return new File([new Uint8Array([0x89, 0x50, 0x4e])], name, { type: 'image/png' });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploading a file', () => {
  it('starts the upload, sends the bytes to the signed address, then has the server verify them', async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(() =>
        json({ assetId: ASSET, uploadUrl: 'https://files.test/up?t=1' }),
      )
      .mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 200 })))
      .mockImplementationOnce(() => json({ asset: summary }));
    vi.stubGlobal('fetch', fetch);
    const result = await uploadFile(png());
    expect(result).toEqual({ ok: true, data: summary });

    const [start, put, verify] = fetch.mock.calls as [
      [string, RequestInit],
      [string, RequestInit],
      [string],
    ];
    expect(start[0]).toBe('/author/assets');
    // The file name travels as a label only; the checksum is the SHA-256 of the three bytes.
    const sent = JSON.parse(start[1].body as string) as Record<string, unknown>;
    expect(sent).toMatchObject({ mediaType: 'image/png', byteSize: 3, filename: 'map.png' });
    expect(String(sent.sha256)).toMatch(/^[0-9a-f]{64}$/u);
    expect(put[0]).toBe('https://files.test/up?t=1');
    expect(put[1]).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/png' } });
    expect(verify[0]).toBe(`/author/assets/${ASSET}/verify`);
  });

  it('does not ask the server to verify a file that never arrived', async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => json({ assetId: ASSET, uploadUrl: 'https://files.test/up' }))
      .mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 403 })));
    vi.stubGlobal('fetch', fetch);
    const result = await uploadFile(png());
    expect(result).toMatchObject({ ok: false, error: { code: 'network' } });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('says why the server rejected the file', async () => {
    const fetch = vi
      .fn()
      .mockImplementationOnce(() => json({ assetId: ASSET, uploadUrl: 'https://files.test/up' }))
      .mockImplementationOnce(() => Promise.resolve(new Response(null, { status: 200 })))
      .mockImplementationOnce(() =>
        json({ error: { code: 'unprocessable', message: 'The file is not a image/png.' } }, 422),
      );
    vi.stubGlobal('fetch', fetch);
    const result = await uploadFile(png());
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'unprocessable', message: 'The file is not a image/png.' },
    });
  });

  it('refuses a type the app does not take, without calling the server', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const svg = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' });
    expect(await uploadFile(svg)).toMatchObject({ ok: false, error: { code: 'unprocessable' } });
    expect(fetch).not.toHaveBeenCalled();
    expect(uploadMediaTypeOf(svg)).toBeNull();
    expect(uploadMediaTypeOf({ type: 'application/pdf' })).toBe('application/pdf');
  });
});
