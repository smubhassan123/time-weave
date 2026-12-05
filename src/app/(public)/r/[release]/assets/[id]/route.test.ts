import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CACHE_CONTROL } from '@/server/helpers/cache-headers';
import { createScenario } from '@/server/public/testing/memory-public';
import type { PublicRepos } from '@/server/repo/public-reads';
import { apiErrorBodySchema } from '@/shared/model';

import { GET } from './route';

const HELD = '0b9e6f3a-1d2c-4f5e-8a7b-6c5d4e3f2a1b';
const OTHER = '1c0f7a4b-2e3d-4a6f-9b8c-7d6e5f4a3b2c';
const DRAWING = '2d1a8b5c-3f4e-4b7a-8c9d-8e7f6a5b4c3d';

const held = vi.hoisted(() => ({ repos: undefined as undefined | PublicRepos }));

vi.mock('@/server/env', () => ({ serverEnv: () => ({ supabaseServiceRoleKey: 'a-test-key' }) }));
vi.mock('@/server/repo/public-reads', () => ({
  publicRepos: () => {
    if (held.repos === undefined) {
      throw new Error('the scenario is not ready');
    }
    return held.repos;
  },
}));

beforeAll(async () => {
  const { AppError } = await import('@/server/http');
  const scenario = await createScenario();
  const files = new Map([
    [`assets/${HELD}`, new Uint8Array([0x89, 0x50])],
    [`assets/${DRAWING}`, new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>')],
  ]);
  held.repos = {
    ...scenario.deps.repos,
    release: (number) =>
      number === 1
        ? scenario.deps.repos.release(1)
        : Promise.reject(new AppError('not_found', 'That release does not exist.')),
    // The release holds two assets; OTHER exists in the bucket but no release holds it.
    assets: {
      released: (_releaseId, assetId) =>
        Promise.resolve(
          assetId === HELD
            ? { storage_key: `assets/${HELD}`, media_type: 'image/png', content_hash: 'h' }
            : assetId === DRAWING
              ? {
                  storage_key: `assets/${DRAWING}`,
                  media_type: 'image/svg+xml',
                  content_hash: 'h',
                }
              : null,
        ),
    },
    files: { download: (key) => Promise.resolve(files.get(key) ?? null) },
  };
});

const call = (release: string, id: string) =>
  GET(new Request('https://example.test/x'), { params: Promise.resolve({ release, id }) });

describe('GET /r/{release}/assets/{id}', () => {
  it('serves the original of a file the release holds, cached for a year, never to be sniffed', async () => {
    const response = await call('1', HELD);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.releaseKeyed);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBeNull();
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([0x89, 0x50]));
  });

  it('sandboxes a drawing', async () => {
    const response = await call('1', DRAWING);
    expect(response.headers.get('content-type')).toBe('image/svg+xml');
    expect(response.headers.get('content-security-policy')).toBe('sandbox');
  });

  it('answers 404, not stored, for an asset the release does not hold', async () => {
    const response = await call('1', OTHER);
    expect(response.status).toBe(404);
    expect(apiErrorBodySchema.parse(await response.json()).error.code).toBe('not_found');
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
  });

  it('answers 404 for a release that is not published, and 400 for an address that is not an id', async () => {
    expect((await call('9', HELD)).status).toBe(404);
    expect((await call('1', 'not-an-id')).status).toBe(400);
  });
});
