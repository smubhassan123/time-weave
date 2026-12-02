import { afterEach, describe, expect, it, vi } from 'vitest';

import { register } from './instrumentation';

const { ensureDatabaseReady } = vi.hoisted(() => ({
  ensureDatabaseReady: vi.fn(() => Promise.resolve({ status: 'ready' as const })),
}));

vi.mock('@/server/startup/database-ready', () => ({ ensureDatabaseReady }));

afterEach(() => {
  vi.unstubAllEnvs();
  ensureDatabaseReady.mockClear();
});

describe('register', () => {
  it('checks the database on the Node.js runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('NEXT_PHASE', 'phase-production-server');
    await register();
    expect(ensureDatabaseReady).toHaveBeenCalledTimes(1);
  });

  it('does nothing on the edge runtime', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'edge');
    await register();
    expect(ensureDatabaseReady).not.toHaveBeenCalled();
  });

  it('does nothing during next build', async () => {
    vi.stubEnv('NEXT_RUNTIME', 'nodejs');
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    await register();
    expect(ensureDatabaseReady).not.toHaveBeenCalled();
  });
});
