import { afterEach, describe, expect, it, vi } from 'vitest';

import pkg from '../../../package.json';

import { getHealth } from './health';

const FULL_SHA = '0123456789abcdef0123456789abcdef01234567';

describe('getHealth', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is ok with HTTP 200 when the database answers', async () => {
    const result = await getHealth({
      probe: () => Promise.resolve({ ok: true, latencyMs: 12 }),
      commitSha: undefined,
    });
    expect(result.httpStatus).toBe(200);
    expect(result.body).toEqual({
      status: 'ok',
      version: pkg.version,
      db: { ok: true, latencyMs: 12 },
    });
  });

  it('is degraded with HTTP 503 when the database check fails', async () => {
    const result = await getHealth({
      probe: () => Promise.resolve({ ok: false, latencyMs: 3000 }),
      commitSha: undefined,
    });
    expect(result.httpStatus).toBe(503);
    expect(result.body.status).toBe('degraded');
    expect(result.body.db).toEqual({ ok: false, latencyMs: 3000 });
  });

  it('is degraded, not a crash, when the probe throws, and leaks nothing', async () => {
    const result = await getHealth({
      probe: () => Promise.reject(new Error('secret-key-xyz connection refused')),
      commitSha: undefined,
    });
    expect(result.httpStatus).toBe(503);
    expect(JSON.stringify(result.body)).not.toContain('secret-key-xyz');
    expect(result.body.db.ok).toBe(false);
  });

  it('is degraded when the environment is missing (real probe, nothing stubbed)', async () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const result = await getHealth();
    expect(result.httpStatus).toBe(503);
    expect(result.body.status).toBe('degraded');
    expect(result.body.db.ok).toBe(false);
    expect(JSON.stringify(result.body)).not.toMatch(/SUPABASE/);
  });

  it('shortens the commit SHA and omits it when there is none', async () => {
    const probe = () => Promise.resolve({ ok: true, latencyMs: 1 });
    const withSha = await getHealth({ probe, commitSha: FULL_SHA });
    expect(withSha.body.commit).toBe('0123456');
    const without = await getHealth({ probe, commitSha: '  ' });
    expect(without.body).not.toHaveProperty('commit');
  });

  it('reads the commit from VERCEL_GIT_COMMIT_SHA by default', async () => {
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', FULL_SHA);
    const result = await getHealth();
    expect(result.body.commit).toBe('0123456');
  });

  it('is never cached', async () => {
    const result = await getHealth({
      probe: () => Promise.resolve({ ok: true, latencyMs: 1 }),
      commitSha: undefined,
    });
    expect(result.headers['Cache-Control']).toBe('no-store');
  });
});
