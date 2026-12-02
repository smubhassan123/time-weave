import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { probeDatabase } from './health-repository';

const mocks = vi.hoisted(() => ({
  query: vi.fn<() => Promise<unknown>>(),
  serviceRoleClient: vi.fn<() => unknown>(),
}));

vi.mock('@/server/supabase/service-role-client', () => ({
  serviceRoleClient: () => mocks.serviceRoleClient(),
}));

const { query, serviceRoleClient } = mocks;

describe('probeDatabase', () => {
  beforeEach(() => {
    query.mockReset();
    serviceRoleClient.mockReset();
    serviceRoleClient.mockReturnValue({
      from: (table: string) => {
        expect(table).toBe('authors');
        return { select: () => ({ limit: () => query() }) };
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is ok when the round trip succeeds', async () => {
    query.mockResolvedValue({ data: [], error: null });
    const probe = await probeDatabase();
    expect(probe.ok).toBe(true);
    expect(probe.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('is not ok when Supabase returns an error', async () => {
    query.mockResolvedValue({ data: null, error: new Error('invalid key') });
    expect((await probeDatabase()).ok).toBe(false);
  });

  it('is not ok when the request rejects', async () => {
    query.mockRejectedValue(new Error('network down'));
    expect((await probeDatabase()).ok).toBe(false);
  });

  it('is not ok when the client cannot be created (missing environment)', async () => {
    serviceRoleClient.mockImplementation(() => {
      throw new Error('Invalid server environment');
    });
    expect((await probeDatabase()).ok).toBe(false);
  });

  it('gives up after the timeout', async () => {
    vi.useFakeTimers();
    query.mockReturnValue(new Promise(() => undefined));
    const pending = probeDatabase(3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect((await pending).ok).toBe(false);
  });
});
