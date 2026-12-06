import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createServerClient = vi.hoisted(() => vi.fn<(...args: unknown[]) => unknown>());
const cookieStore = vi.hoisted(() => ({
  getAll: vi.fn<() => unknown>(),
  set: vi.fn<(name: string, value: string, options?: unknown) => void>(),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: (...args: unknown[]) => createServerClient(...args),
}));
vi.mock('next/headers', () => ({ cookies: () => Promise.resolve(cookieStore) }));

const URL = 'http://127.0.0.1:54321';
const ANON = 'anon-key-value-1234567890';

interface CookieAdapter {
  getAll: () => unknown;
  setAll: (cookies: { name: string; value: string; options?: Record<string, unknown> }[]) => void;
}

function adapter(): CookieAdapter {
  const options = createServerClient.mock.calls[0]?.[2] as { cookies: CookieAdapter };
  return options.cookies;
}

async function createSessionClient() {
  const loaded = await import('./session-client');
  return loaded.createSessionClient();
}

describe('createSessionClient', () => {
  beforeEach(() => {
    vi.resetModules();
    createServerClient.mockReset();
    createServerClient.mockReturnValue({ marker: 'client' });
    cookieStore.getAll.mockReset();
    cookieStore.set.mockReset();
    vi.stubEnv('SUPABASE_URL', URL);
    vi.stubEnv('SUPABASE_ANON_KEY', ANON);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-role-value-abcdefghij');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is bound to the anon key, never the service-role key', async () => {
    await createSessionClient();
    const [url, key] = createServerClient.mock.calls[0] ?? [];
    expect(url).toBe(URL);
    expect(key).toBe(ANON);
  });

  it('keeps the session cookie away from page scripts', async () => {
    await createSessionClient();
    const options = createServerClient.mock.calls[0]?.[2] as { cookieOptions: unknown };
    expect(options.cookieOptions).toMatchObject({ httpOnly: true, sameSite: 'lax' });
  });

  it('reads the request cookies', async () => {
    cookieStore.getAll.mockReturnValue([{ name: 'sb-token', value: 'abc' }]);
    await createSessionClient();
    expect(adapter().getAll()).toEqual([{ name: 'sb-token', value: 'abc' }]);
  });

  it('writes refreshed cookies to the store', async () => {
    await createSessionClient();
    adapter().setAll([{ name: 'sb-token', value: 'new', options: { path: '/' } }]);
    expect(cookieStore.set).toHaveBeenCalledWith('sb-token', 'new', { path: '/' });
  });

  it('ignores the error Next.js raises when a Server Component sets a cookie', async () => {
    cookieStore.set.mockImplementation(() => {
      throw new Error('Cookies can only be modified in a Server Action or Route Handler');
    });
    await createSessionClient();
    expect(() => {
      adapter().setAll([{ name: 'sb-token', value: 'new' }]);
    }).not.toThrow();
  });

  it('throws when the environment is missing', async () => {
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    await expect(createSessionClient()).rejects.toThrow(/SUPABASE_ANON_KEY is missing or empty/);
  });
});
