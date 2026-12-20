import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import {
  checkResponseSchema,
  publishResponseSchema,
  apiErrorBodySchema,
  type ApiErrorBody,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { apiFetch } from './api-fetch';

const schema = z.strictObject({ name: z.string() });

function answer(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
}

function stubFetch(response: Response | Error) {
  const fetch = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiFetch', () => {
  it('returns the data of a successful answer, parsed with the schema', async () => {
    stubFetch(answer({ name: 'Badr' }));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toEqual({
      ok: true,
      data: { name: 'Badr' },
    });
  });

  it('asks for a low priority only when told to', async () => {
    const fetch = stubFetch(answer({ name: 'a' }));
    await apiFetch('/x', { method: 'GET', schema, priority: 'low' });
    expect(fetch).toHaveBeenCalledWith('/x', { method: 'GET', cache: 'no-store', priority: 'low' });
  });

  it('sends a GET with no body, and a POST with its body as JSON', async () => {
    const fetch = stubFetch(answer({ name: 'a' }));
    await apiFetch('/x', { method: 'GET', schema });
    await apiFetch('/y', { method: 'POST', body: { a: 1 }, schema });
    expect(fetch).toHaveBeenNthCalledWith(1, '/x', { method: 'GET', cache: 'no-store' });
    expect(fetch).toHaveBeenNthCalledWith(2, '/y', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: '{"a":1}',
    });
  });

  it('returns the server error body as a typed error, with its details', async () => {
    const body: ApiErrorBody = {
      error: {
        code: 'conflict',
        message: 'The edit was not saved.',
        details: [{ path: 'entity:1', message: 'the slug is taken' }],
      },
    };
    stubFetch(answer(body, 409));
    expect(apiErrorBodySchema.parse(body)).toEqual(body);
    await expect(apiFetch('/x', { method: 'POST', body: {}, schema })).resolves.toEqual({
      ok: false,
      error: {
        code: 'conflict',
        message: 'The edit was not saved.',
        details: [{ path: 'entity:1', message: 'the slug is taken' }],
      },
    });
  });

  it('gives an error body with no details an empty list', async () => {
    stubFetch(answer({ error: { code: 'unauthorized', message: 'Sign in.' } }, 401));
    const result = await apiFetch('/x', { method: 'GET', schema });
    expect(result).toEqual({
      ok: false,
      error: { code: 'unauthorized', message: 'Sign in.', details: [] },
    });
  });

  it('reports a network failure as `network`, with the words from the strings', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toEqual({
      ok: false,
      error: { code: 'network', message: strings.api.errors.network, details: [] },
    });
  });

  it('reports an answer that does not match the schema as `invalid_response`', async () => {
    stubFetch(answer({ name: 42 }));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toMatchObject({
      ok: false,
      error: { code: 'invalid_response', message: strings.api.errors.invalid_response },
    });
  });

  it('reports a success that is not JSON as `invalid_response`', async () => {
    stubFetch(answer('<html>Gateway</html>'));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toMatchObject({
      ok: false,
      error: { code: 'invalid_response' },
    });
  });

  it('reports a failure that is not our error body (a proxy page) as `invalid_response`', async () => {
    stubFetch(answer('<html>Bad gateway</html>', 502));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toMatchObject({
      ok: false,
      error: { code: 'invalid_response' },
    });
    stubFetch(answer({ message: 'nope' }, 500));
    await expect(apiFetch('/x', { method: 'GET', schema })).resolves.toMatchObject({
      ok: false,
      error: { code: 'invalid_response' },
    });
  });

  it('reads a publish that ended blocked or failed as data, not as an error (FU-30)', async () => {
    const blocked = {
      status: 'blocked',
      operationId: '00000000-0000-4000-8000-000000000001',
      reason: 'validation',
      problems: [],
    };
    stubFetch(answer(blocked));
    await expect(
      apiFetch('/author/releases', { method: 'POST', body: {}, schema: publishResponseSchema }),
    ).resolves.toEqual({ ok: true, data: blocked });

    const failed = {
      status: 'failed',
      operationId: '00000000-0000-4000-8000-000000000002',
      reason: 'resource_limit',
      message: 'Too large.',
      report: {},
    };
    stubFetch(answer(failed));
    await expect(
      apiFetch('/author/releases', { method: 'POST', body: {}, schema: publishResponseSchema }),
    ).resolves.toEqual({ ok: true, data: failed });
  });

  it('parses a check answer with the model schema', async () => {
    const check = { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] };
    stubFetch(answer(check));
    await expect(
      apiFetch('/author/check', { method: 'GET', schema: checkResponseSchema }),
    ).resolves.toEqual({ ok: true, data: check });
  });
});
