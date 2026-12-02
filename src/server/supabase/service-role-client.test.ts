import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createClient = vi.hoisted(() => vi.fn<(...args: unknown[]) => unknown>());

vi.mock('@supabase/supabase-js', () => ({
  createClient: (...args: unknown[]) => createClient(...args),
}));

const URL = 'http://127.0.0.1:54321';
const SERVICE = 'service-role-value-abcdefghij';

describe('serviceRoleClient', () => {
  beforeEach(() => {
    vi.resetModules();
    createClient.mockReset();
    createClient.mockImplementation(() => ({ marker: Symbol('client') }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function stubEnv(): void {
    vi.stubEnv('SUPABASE_URL', URL);
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon-key-value-1234567890');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE);
  }

  it('creates nothing at import time', async () => {
    await import('./service-role-client');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('uses the service-role key and keeps no session', async () => {
    stubEnv();
    const { serviceRoleClient } = await import('./service-role-client');
    serviceRoleClient();
    expect(createClient).toHaveBeenCalledTimes(1);
    const [url, key, options] = createClient.mock.calls[0] ?? [];
    expect(url).toBe(URL);
    expect(key).toBe(SERVICE);
    expect(options).toMatchObject({ auth: { persistSession: false, autoRefreshToken: false } });
  });

  it('creates one client and reuses it', async () => {
    stubEnv();
    const { serviceRoleClient } = await import('./service-role-client');
    expect(serviceRoleClient()).toBe(serviceRoleClient());
    expect(createClient).toHaveBeenCalledTimes(1);
  });

  it('throws naming the variables when the environment is missing', async () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const { serviceRoleClient } = await import('./service-role-client');
    expect(() => serviceRoleClient()).toThrow(/SUPABASE_SERVICE_ROLE_KEY is missing or empty/);
    expect(createClient).not.toHaveBeenCalled();
  });
});
