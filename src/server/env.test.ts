import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseServerEnv } from './env';

const ANON = 'anon-key-value-1234567890';
const SERVICE = 'service-role-value-abcdefghij';

const valid = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: ANON,
  SUPABASE_SERVICE_ROLE_KEY: SERVICE,
};

function messageOf(source: Record<string, string | undefined>): string {
  try {
    parseServerEnv(source);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected parseServerEnv to throw');
}

describe('parseServerEnv', () => {
  it('returns a typed, frozen object for a valid environment', () => {
    const env = parseServerEnv(valid);
    expect(env).toEqual({
      supabaseUrl: 'http://127.0.0.1:54321',
      supabaseAnonKey: ANON,
      supabaseServiceRoleKey: SERVICE,
    });
    expect(Object.isFrozen(env)).toBe(true);
  });

  it('reads the optional publish limits, and leaves them out when not set or blank', () => {
    expect(parseServerEnv(valid).publishMaxGroupPoints).toBeUndefined();
    const env = parseServerEnv({
      ...valid,
      PUBLISH_MAX_GROUP_POINTS: ' 500 ',
      PUBLISH_MAX_RUNTIME_MS: '',
    });
    expect(env.publishMaxGroupPoints).toBe(500);
    expect(env.publishMaxRuntimeMs).toBeUndefined();
  });

  it('reads the optional rate limits, and leaves them out when not set', () => {
    expect(parseServerEnv(valid).publicRateLimitPerMinute).toBeUndefined();
    const env = parseServerEnv({
      ...valid,
      PUBLIC_RATE_LIMIT_PER_MINUTE: '120',
      PUBLIC_SEARCH_RATE_LIMIT_PER_MINUTE: ' 10 ',
    });
    expect(env.publicRateLimitPerMinute).toBe(120);
    expect(env.publicSearchRateLimitPerMinute).toBe(10);
    expect(messageOf({ ...valid, PUBLIC_RATE_LIMIT_PER_MINUTE: '0' })).toContain(
      'PUBLIC_RATE_LIMIT_PER_MINUTE must be a positive integer',
    );
  });

  it.each(['0', '-5', '1.5', 'many', '1e3'])('rejects %s as a publish limit', (value) => {
    expect(messageOf({ ...valid, PUBLISH_MAX_RUNTIME_MS: value })).toContain(
      'PUBLISH_MAX_RUNTIME_MS must be a positive integer',
    );
  });

  it('accepts a hosted https URL and ignores unrelated variables', () => {
    const env = parseServerEnv({
      ...valid,
      SUPABASE_URL: 'https://lwwzlnnbntvktfxqrlcj.supabase.co',
      NODE_ENV: 'test',
      NEXT_PUBLIC_SITE_NAME: 'Time Weave',
    });
    expect(env.supabaseUrl).toBe('https://lwwzlnnbntvktfxqrlcj.supabase.co');
  });

  it('trims surrounding whitespace, such as a trailing newline pasted into a dashboard', () => {
    const env = parseServerEnv({ ...valid, SUPABASE_ANON_KEY: `${ANON}\n` });
    expect(env.supabaseAnonKey).toBe(ANON);
  });

  it.each(['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'] as const)(
    'names %s when it is missing',
    (name) => {
      const { [name]: _removed, ...rest } = valid;
      expect(messageOf(rest)).toContain(`${name} is missing or empty`);
    },
  );

  it('treats an empty or blank value as missing', () => {
    const message = messageOf({ ...valid, SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '  ' });
    expect(message).toContain('SUPABASE_ANON_KEY is missing or empty');
    expect(message).toContain('SUPABASE_SERVICE_ROLE_KEY is missing or empty');
  });

  it('lists every problem at once', () => {
    const message = messageOf({});
    expect(message).toContain('SUPABASE_URL');
    expect(message).toContain('SUPABASE_ANON_KEY');
    expect(message).toContain('SUPABASE_SERVICE_ROLE_KEY');
  });

  it.each(['not a url', 'localhost:54321', 'ftp://example.com', 'supabase.co'])(
    'rejects the malformed URL %j',
    (url) => {
      expect(messageOf({ ...valid, SUPABASE_URL: url })).toContain(
        'SUPABASE_URL must be a valid http(s) URL',
      );
    },
  );

  it('never prints a secret value or a rejected URL', () => {
    const badUrl = 'https://user:hunter2@not a url';
    const messages = [
      messageOf({ ...valid, SUPABASE_URL: badUrl }),
      messageOf({ ...valid, SUPABASE_URL: 'bad value', SUPABASE_ANON_KEY: '' }),
      messageOf({ ...valid, NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: SERVICE }),
      messageOf({ ...valid, NEXT_PUBLIC_ANON: ANON }),
    ];
    for (const message of messages) {
      expect(message).not.toContain(ANON);
      expect(message).not.toContain(SERVICE);
      expect(message).not.toContain('hunter2');
      expect(message).not.toContain('bad value');
    }
  });

  it('rejects a NEXT_PUBLIC_ variable named like a service-role key or secret', () => {
    const message = messageOf({ ...valid, NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY: 'x' });
    expect(message).toContain('NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY must not exist');
    expect(messageOf({ ...valid, NEXT_PUBLIC_API_SECRET: 'x' })).toContain(
      'NEXT_PUBLIC_API_SECRET must not exist',
    );
  });

  it('rejects any NEXT_PUBLIC_ variable that holds either key, whatever its name', () => {
    expect(messageOf({ ...valid, NEXT_PUBLIC_KEY: SERVICE })).toContain(
      'NEXT_PUBLIC_KEY must not exist',
    );
    expect(messageOf({ ...valid, NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON })).toContain(
      'NEXT_PUBLIC_SUPABASE_ANON_KEY must not exist',
    );
  });
});

describe('serverEnv', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('does not read the environment at import time', async () => {
    vi.resetModules();
    await expect(import('./env')).resolves.toHaveProperty('serverEnv');
  });

  it('reads process.env once and caches the result', async () => {
    vi.resetModules();
    const { serverEnv: fresh } = await import('./env');
    vi.stubEnv('SUPABASE_URL', valid.SUPABASE_URL);
    vi.stubEnv('SUPABASE_ANON_KEY', ANON);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', SERVICE);
    const first = fresh();
    vi.stubEnv('SUPABASE_URL', 'https://other.example.com');
    expect(fresh()).toBe(first);
    expect(first.supabaseUrl).toBe(valid.SUPABASE_URL);
  });

  it('throws with the variable names when process.env is incomplete', async () => {
    vi.resetModules();
    const { serverEnv: fresh } = await import('./env');
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    expect(() => fresh()).toThrow(/SUPABASE_URL is missing or empty/);
  });
});
