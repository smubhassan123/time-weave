import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ServerEnv } from '../env';

import {
  checkDatabase,
  describeReadiness,
  ensureDatabaseReady,
  type Logger,
  type ProbeClient,
} from './database-ready';

const SERVICE_KEY = 'service-role-secret-abcdefghij';

const localEnv: ServerEnv = {
  supabaseUrl: 'http://127.0.0.1:54321',
  supabaseAnonKey: 'anon-key-value-1234567890',
  supabaseServiceRoleKey: SERVICE_KEY,
};

const hostedEnv: ServerEnv = { ...localEnv, supabaseUrl: 'https://abcdefgh.supabase.co' };

type Reply = { error: { code?: string; message: string } | null; status: number } | Error;

/** A stub client whose one query answers with `reply` (or rejects, for an Error). */
function stubClient(reply: Reply): { client: ProbeClient; signals: AbortSignal[] } {
  const signals: AbortSignal[] = [];
  const client: ProbeClient = {
    from: () => ({
      select: () => ({
        limit: () => ({
          abortSignal: (signal) => {
            signals.push(signal);
            return reply instanceof Error ? Promise.reject(reply) : Promise.resolve(reply);
          },
        }),
      }),
    }),
  };
  return { client, signals };
}

function recordingLogger(): Logger & { infos: string[]; warns: string[] } {
  const infos: string[] = [];
  const warns: string[] = [];
  return {
    infos,
    warns,
    info: (message) => infos.push(message),
    warn: (message) => warns.push(message),
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('checkDatabase', () => {
  it('is ready when the query succeeds, and passes a timeout signal', async () => {
    const { client, signals } = stubClient({ error: null, status: 200 });
    expect(await checkDatabase(client)).toEqual({ status: 'ready' });
    expect(signals).toHaveLength(1);
  });

  it.each(['PGRST205', '42P01'])('reports a missing table for %s', async (code) => {
    const { client } = stubClient({ error: { code, message: 'no such table' }, status: 404 });
    expect(await checkDatabase(client)).toEqual({
      status: 'schema_missing',
      detail: 'no such table',
    });
  });

  it('reports unreachable for a connection error with no database code', async () => {
    const { client } = stubClient({
      error: { code: '', message: 'TypeError: fetch failed' },
      status: 0,
    });
    expect(await checkDatabase(client)).toEqual({
      status: 'unreachable',
      detail: 'TypeError: fetch failed',
    });
  });

  it('reports unreachable when the call throws instead of returning an error', async () => {
    const { client } = stubClient(new Error('connect ECONNREFUSED 127.0.0.1:54321'));
    expect(await checkDatabase(client)).toEqual({
      status: 'unreachable',
      detail: 'connect ECONNREFUSED 127.0.0.1:54321',
    });
  });

  it('reports any other database answer as an error with its code', async () => {
    const { client } = stubClient({
      error: { code: 'PGRST301', message: 'JWT invalid' },
      status: 401,
    });
    expect(await checkDatabase(client)).toEqual({
      status: 'error',
      detail: 'HTTP 401 PGRST301 JWT invalid',
    });
  });

  it('reports a bare HTTP status with no code or message as an error', async () => {
    const { client } = stubClient({ error: { code: '', message: '' }, status: 401 });
    expect(await checkDatabase(client)).toEqual({ status: 'error', detail: 'HTTP 401' });
  });

  it('reports a gateway error as unreachable', async () => {
    const { client } = stubClient({ error: { code: '', message: '' }, status: 502 });
    expect(await checkDatabase(client)).toEqual({ status: 'unreachable', detail: 'HTTP 502' });
  });
});

describe('describeReadiness', () => {
  it('names the local fix for an unreachable or empty local database', () => {
    expect(
      describeReadiness({ status: 'unreachable', detail: 'fetch failed' }, localEnv.supabaseUrl),
    ).toContain('npm run db:start');
    expect(
      describeReadiness({ status: 'schema_missing', detail: 'missing' }, localEnv.supabaseUrl),
    ).toContain('npm run db:reset');
  });

  it('names the hosted fix for a hosted database', () => {
    const line = describeReadiness(
      { status: 'schema_missing', detail: 'missing' },
      hostedEnv.supabaseUrl,
    );
    expect(line).toContain('hosted');
    expect(line).toContain('db push');
    expect(line).not.toContain('npm run db:');
  });

  it('never includes a key', () => {
    for (const status of ['unreachable', 'schema_missing', 'error'] as const) {
      expect(describeReadiness({ status, detail: 'x' }, localEnv.supabaseUrl)).not.toContain(
        SERVICE_KEY,
      );
    }
  });
});

describe('ensureDatabaseReady', () => {
  it('logs one info line when the database is ready', async () => {
    const log = recordingLogger();
    const { client } = stubClient({ error: null, status: 200 });
    const result = await ensureDatabaseReady({ env: localEnv, createProbe: () => client, log });
    expect(result).toEqual({ status: 'ready' });
    expect(log.infos).toHaveLength(1);
    expect(log.infos[0]).toContain('[db] ready');
    expect(log.warns).toEqual([]);
  });

  it('logs one warning, and does not throw, when the database is unreachable', async () => {
    const log = recordingLogger();
    const { client } = stubClient(new Error('fetch failed'));
    const result = await ensureDatabaseReady({ env: localEnv, createProbe: () => client, log });
    expect(result.status).toBe('unreachable');
    expect(log.warns).toHaveLength(1);
    expect(log.warns[0]).toContain('npm run db:start');
    expect(log.infos).toEqual([]);
  });

  it('logs one warning, and does not throw, when the schema is missing', async () => {
    const log = recordingLogger();
    const { client } = stubClient({
      error: { code: 'PGRST205', message: 'not in schema cache' },
      status: 404,
    });
    const result = await ensureDatabaseReady({ env: hostedEnv, createProbe: () => client, log });
    expect(result.status).toBe('schema_missing');
    expect(log.warns).toHaveLength(1);
    expect(log.warns[0]).toContain('db push');
  });

  it('builds the probe from the validated environment', async () => {
    const seen: ServerEnv[] = [];
    const { client } = stubClient({ error: null, status: 200 });
    await ensureDatabaseReady({
      env: localEnv,
      createProbe: (env) => {
        seen.push(env);
        return client;
      },
      log: recordingLogger(),
    });
    expect(seen).toEqual([localEnv]);
  });

  it('throws the environment error, naming the variables, when the environment is invalid', async () => {
    vi.stubEnv('SUPABASE_URL', '');
    vi.stubEnv('SUPABASE_ANON_KEY', '');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '');
    const createProbe = vi.fn();
    await expect(ensureDatabaseReady({ createProbe, log: recordingLogger() })).rejects.toThrow(
      /SUPABASE_URL is missing or empty/,
    );
    expect(createProbe).not.toHaveBeenCalled();
  });
});
