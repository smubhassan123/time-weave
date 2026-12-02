import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HealthResult } from '@/server/health/health';

import { dynamic, GET } from './route';

const getHealth = vi.hoisted(() => vi.fn<() => Promise<HealthResult>>());

vi.mock('@/server/health/health', () => ({ getHealth: () => getHealth() }));

describe('GET /api/health', () => {
  beforeEach(() => {
    getHealth.mockReset();
  });

  it('is rendered per request, never at build time', () => {
    expect(dynamic).toBe('force-dynamic');
  });

  it('returns 200 with the JSON body and no-store when ok', async () => {
    getHealth.mockResolvedValue({
      httpStatus: 200,
      headers: { 'Cache-Control': 'no-store' },
      body: { status: 'ok', version: '1.2.3', commit: 'abcdef0', db: { ok: true, latencyMs: 5 } },
    });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      status: 'ok',
      version: '1.2.3',
      commit: 'abcdef0',
      db: { ok: true, latencyMs: 5 },
    });
  });

  it('returns 503 when degraded', async () => {
    getHealth.mockResolvedValue({
      httpStatus: 503,
      headers: { 'Cache-Control': 'no-store' },
      body: { status: 'degraded', version: '1.2.3', db: { ok: false, latencyMs: 3000 } },
    });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
