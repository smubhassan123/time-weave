import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeSession } from '@/server/auth/testing/fake-session';
import type { Visitor } from '@/server/auth/testing/fake-session';
import { createMemoryAssets } from '@/server/author/testing/memory-assets';
import { sha256Hex } from '@/server/helpers/sha256-hex';
import type * as Repo from '@/server/repo';
import {
  apiErrorBodySchema,
  assetResponseSchema,
  drawingResponseSchema,
  uploadTicketSchema,
} from '@/shared/model';

import { GET as getDrawing } from './assets/[id]/drawing/route';
import { GET as getFile } from './assets/[id]/route';
import { POST as postVerify } from './assets/[id]/verify/route';
import { POST as postUpload } from './assets/route';
import { POST as postDrawing } from './drawings/route';

const state = vi.hoisted(() => {
  const empty: { db: unknown; memory: unknown } = { db: undefined, memory: undefined };
  return empty;
});

vi.mock('@/server/supabase/session-client', () => ({
  createSessionClient: () => Promise.resolve(state.db),
}));
vi.mock('@/server/repo', async (importOriginal) => {
  const original = await importOriginal<typeof Repo>();
  const deps = () => (state.memory as ReturnType<typeof createMemoryAssets>).deps;
  return {
    ...original,
    createRepositories: () => ({ assets: deps().assets }),
    createServiceRoleAttachmentRepo: () => deps().files,
  };
});

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 7]);
const UPLOAD = {
  mediaType: 'image/png',
  byteSize: PNG.length,
  sha256: sha256Hex(PNG),
  filename: 'a.png',
};
const DRAWING = { drawing: { strokes: [{ color: 'ink', points: [[1, 2]] }] } };
const ID = '0b9e6f3a-1d2c-4f5e-8a7b-6c5d4e3f2a1b';

const request = (method: string, body?: unknown) =>
  new Request('http://localhost/author/x', {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const none = { params: Promise.resolve({}) };
const withId = (id: string) => ({ params: Promise.resolve({ id }) });

function signIn(visitor: Visitor) {
  const memory = createMemoryAssets();
  state.db = fakeSession(visitor).db;
  state.memory = memory;
  return memory;
}

beforeEach(() => {
  state.db = undefined;
  state.memory = undefined;
});

describe('every attachment route', () => {
  const routes = [
    ['POST /author/assets', () => postUpload(request('POST', UPLOAD), none)],
    ['GET /author/assets/{id}', () => getFile(request('GET'), withId(ID))],
    ['POST /author/assets/{id}/verify', () => postVerify(request('POST'), withId(ID))],
    ['GET /author/assets/{id}/drawing', () => getDrawing(request('GET'), withId(ID))],
    ['POST /author/drawings', () => postDrawing(request('POST', DRAWING), none)],
  ] as const;

  it.each(routes)(
    '%s rejects a visitor with no session as 401, touching nothing',
    async (_n, call) => {
      const memory = signIn('anonymous');
      const response = await call();
      expect(response.status).toBe(401);
      expect(apiErrorBodySchema.parse(await response.json()).error.code).toBe('unauthorized');
      expect(memory.rows.size).toBe(0);
      expect(memory.calls).toEqual([]);
    },
  );

  it.each(routes)('%s rejects a signed-in user who is not the author as 403', async (_n, call) => {
    const memory = signIn('other-user');
    const response = await call();
    expect(response.status).toBe(403);
    expect(memory.rows.size).toBe(0);
    expect(memory.calls).toEqual([]);
  });
});

describe('an upload through the routes', () => {
  it('starts, receives the file, verifies it, and then serves it to the author only', async () => {
    const memory = signIn('author');
    const started = await postUpload(request('POST', UPLOAD), none);
    expect(started.status).toBe(200);
    const ticket = uploadTicketSchema.parse(await started.json());
    memory.objects.set(`tmp/${ticket.assetId}`, PNG);

    const verified = await postVerify(request('POST'), withId(ticket.assetId));
    expect(assetResponseSchema.parse(await verified.json()).asset.status).toBe('verified');

    const file = await getFile(request('GET'), withId(ticket.assetId));
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/png');
    expect(file.headers.get('x-content-type-options')).toBe('nosniff');
    expect(file.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses a file type the app does not accept, SVG included', async () => {
    signIn('author');
    for (const mediaType of ['image/svg+xml', 'text/html', 'application/zip']) {
      const response = await postUpload(request('POST', { ...UPLOAD, mediaType }), none);
      expect(response.status, mediaType).toBe(400);
    }
    const tooBig = await postUpload(
      request('POST', { ...UPLOAD, byteSize: 26 * 1024 * 1024 }),
      none,
    );
    expect(tooBig.status).toBe(400);
  });

  it('answers 404 for a file that is not a verified asset', async () => {
    signIn('author');
    expect((await getFile(request('GET'), withId(ID))).status).toBe(404);
  });
});

describe('drawings through the routes', () => {
  it('saves the strokes as a verified SVG asset and reads them back', async () => {
    signIn('author');
    const saved = await postDrawing(request('POST', DRAWING), none);
    const { asset } = assetResponseSchema.parse(await saved.json());
    expect(asset).toMatchObject({ mediaType: 'image/svg+xml', status: 'verified' });

    const file = await getFile(request('GET'), withId(asset.id));
    expect(file.headers.get('content-security-policy')).toBe('sandbox');
    const back = await getDrawing(request('GET'), withId(asset.id));
    expect(drawingResponseSchema.parse(await back.json())).toEqual(DRAWING);
  });

  it('refuses strokes that are not a drawing', async () => {
    signIn('author');
    const response = await postDrawing(
      request('POST', { drawing: { strokes: [{ color: 'red', points: [[1, 2]] }] } }),
      none,
    );
    expect(response.status).toBe(400);
  });
});
