import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { z } from 'zod';

import type { Author } from '@/server/auth/require-author';
import { CACHE_CONTROL } from '@/server/helpers/cache-headers';
import { RepoError } from '@/server/repo';
import { apiErrorBodySchema, releaseParamSchema } from '@/shared/model';
import type { ApiErrorBody } from '@/shared/model';

import { AppError } from './errors';
import { authorRoute, publicRoute } from './route';

const requireAuthor = vi.hoisted(() => vi.fn<() => Promise<Author>>());
vi.mock('@/server/auth/require-author', () => ({ requireAuthor: () => requireAuthor() }));

const AUTHOR = { userId: 'user-1', db: {} } as unknown as Author;
const ID = '00000000-0000-4000-8000-000000000001';

const post = (body: string, url = 'http://localhost/author/x') =>
  new Request(url, { method: 'POST', body });
const context = (params: Record<string, string> = {}) => ({ params: Promise.resolve(params) });

async function errorOf(response: Response): Promise<ApiErrorBody['error']> {
  return apiErrorBodySchema.parse(await response.json()).error;
}

beforeEach(() => {
  requireAuthor.mockReset();
  requireAuthor.mockResolvedValue(AUTHOR);
});

describe('authorRoute', () => {
  const schemas = {
    params: z.strictObject({ id: z.uuid() }),
    query: z.strictObject({ page: z.coerce.number().int().min(1) }),
    body: z.strictObject({ name: z.string().min(1) }),
  };

  it('checks the author before it reads the request: 401 for no session, 403 for anyone else', async () => {
    const handler = vi.fn(() => Promise.resolve({}));
    const route = authorRoute(schemas, handler);
    // The body is not even valid JSON, and the params would not parse: the answer is still 401/403.
    const request = post('not json', 'http://localhost/author/x?page=zero');

    requireAuthor.mockRejectedValueOnce(new AppError('unauthorized', 'Sign in.'));
    const anonymous = await route(request, context({ id: 'nope' }));
    expect(anonymous.status).toBe(401);
    expect((await errorOf(anonymous)).code).toBe('unauthorized');

    requireAuthor.mockRejectedValueOnce(new AppError('forbidden', 'Not you.'));
    const other = await route(request, context({ id: 'nope' }));
    expect(other.status).toBe(403);
    expect((await errorOf(other)).code).toBe('forbidden');

    expect(handler).not.toHaveBeenCalled();
  });

  it('gives the handler the parsed params, query, and body, with the author and the request', async () => {
    const handler = vi.fn(
      ({ params, query, body }: { params: unknown; query: unknown; body: unknown }) =>
        Promise.resolve({ params, query, body }),
    );
    const route = authorRoute(schemas, handler);
    const request = post('{"name":"Ali"}', 'http://localhost/author/x?page=2&page=3');
    const response = await route(request, context({ id: ID }));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      params: { id: ID },
      query: { page: 3 },
      body: { name: 'Ali' },
    });
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ author: AUTHOR, request }));
  });

  it('gives the handler a timer that already holds how long the sign-in took', async () => {
    let timings: unknown;
    const route = authorRoute({}, ({ timer }) => {
      timings = timer.timings();
      return Promise.resolve({});
    });
    await route(post(''), context());
    expect(timings).toEqual({
      stages: { signIn: expect.any(Number) as number },
      requests: 0,
      rows: 0,
    });
  });

  it.each([
    [
      'params',
      () => route()(post('{"name":"a"}', 'http://localhost/x?page=1'), context({ id: 'nope' })),
    ],
    [
      'query',
      () => route()(post('{"name":"a"}', 'http://localhost/x?page=0'), context({ id: ID })),
    ],
    ['body', () => route()(post('{"name":""}', 'http://localhost/x?page=1'), context({ id: ID }))],
  ])('answers 400 with the field paths when the %s does not match', async (where, send) => {
    const response = await send();
    expect(response.status).toBe(400);
    const error = await errorOf(response);
    expect(error.code).toBe('bad_request');
    expect(error.details?.length).toBeGreaterThan(0);
    for (const detail of error.details ?? []) {
      expect(detail.path.startsWith(`${where}.`)).toBe(true);
    }
  });

  it('answers 400 when the body is not JSON', async () => {
    const response = await route()(post('{oops', 'http://localhost/x?page=1'), context({ id: ID }));
    expect(response.status).toBe(400);
    expect((await errorOf(response)).message).toBe('The request body is not valid JSON.');
  });

  it('does not read a body the route does not declare', async () => {
    const response = await authorRoute({}, () => Promise.resolve({ ok: true }))(
      post('not json'),
      context(),
    );
    expect(response.status).toBe(200);
  });

  it('is never stored, whether it succeeds or fails', async () => {
    const ok = await authorRoute({}, () => Promise.resolve({}))(post(''), context());
    expect(ok.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
    const failed = await authorRoute({}, () => Promise.reject(new AppError('not_found', 'Gone.')))(
      post(''),
      context(),
    );
    expect(failed.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
  });

  it('answers with the route’s own success status', async () => {
    const response = await authorRoute({ status: 201 }, () => Promise.resolve({}))(
      post(''),
      context(),
    );
    expect(response.status).toBe(201);
  });

  it('answers a file as the handler made it, with its own headers', async () => {
    const route = authorRoute({}, () =>
      Promise.resolve(new Response('bytes', { headers: { 'Content-Type': 'image/png' } })),
    );
    const response = await route(post('', 'http://localhost/author/x'), context());
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(await response.text()).toBe('bytes');
  });

  it('maps what the handler throws to the shared error body', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fail = (error: Error) =>
      authorRoute({}, () => Promise.reject(error))(post(''), context());

    const missing = await fail(new AppError('not_found', 'No such thing.'));
    expect(missing.status).toBe(404);
    expect(await errorOf(missing)).toEqual({ code: 'not_found', message: 'No such thing.' });

    const repo = await fail(new RepoError('conflict', { table: 't', operation: 'o' }, 'x'));
    expect(repo.status).toBe(409);

    const crash = await fail(new Error('boom'));
    expect(crash.status).toBe(500);
    expect((await errorOf(crash)).message).not.toContain('boom');
    log.mockRestore();
  });

  function route() {
    return authorRoute(schemas, () => Promise.resolve({}));
  }
});

describe('publicRoute', () => {
  let write: MockInstance<typeof process.stdout.write>;
  const lines = () => write.mock.calls.map(([line]) => JSON.parse(String(line)) as unknown);

  beforeEach(() => {
    write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs one public_read metric per answer: the route, the status, and how long it took', async () => {
    const route = publicRoute(
      { cache: 'releaseKeyed', params: z.strictObject({ id: z.uuid() }) },
      () => Promise.resolve({}),
    );
    await route(new Request(`http://localhost/api/r/7/events/${ID}`), context({ id: ID }));
    await route(new Request('http://localhost/api/r/7/events/nope'), context({ id: 'nope' }));
    expect(lines()).toEqual([
      {
        metric: 'public_read',
        route: '/api/r/:n/events/:id',
        status: 200,
        ms: expect.any(Number) as number,
      },
      {
        metric: 'public_read',
        route: '/api/r/:n/events/nope',
        status: 400,
        ms: expect.any(Number) as number,
      },
    ]);
  });

  it('never asks who the caller is, and caches by the route’s policy', async () => {
    const route = publicRoute(
      { cache: 'releaseKeyed', params: z.strictObject({ id: z.uuid() }) },
      ({ params }) => Promise.resolve({ id: params.id }),
    );
    const response = await route(new Request('http://localhost/r/x'), context({ id: ID }));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.releaseKeyed);
    expect(await response.json()).toEqual({ id: ID });
    expect(requireAuthor).not.toHaveBeenCalled();
  });

  it('answers the preview `private, no-store` whatever the route’s policy, for data, a file, and an error', async () => {
    const params = z.strictObject({ release: releaseParamSchema });
    const data = publicRoute({ cache: 'releaseKeyed', params }, () => Promise.resolve({ ok: 1 }));
    const file = publicRoute({ cache: 'releaseKeyed', params }, () =>
      Promise.resolve(
        new Response('bytes', { headers: { 'Cache-Control': 'public, max-age=31536000' } }),
      ),
    );
    const refused = publicRoute({ cache: 'releaseKeyed', params }, () =>
      Promise.reject(new AppError('unauthorized', 'Sign in.')),
    );
    for (const route of [data, file, refused]) {
      const response = await route(
        new Request('http://localhost/api/r/preview/x'),
        context({ release: 'preview' }),
      );
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(
      (await refused(new Request('http://localhost/x'), context({ release: 'preview' }))).status,
    ).toBe(401);
    // A published release keeps its policy.
    const published = await data(new Request('http://localhost/x'), context({ release: '7' }));
    expect(published.headers.get('cache-control')).toBe(CACHE_CONTROL.releaseKeyed);
  });

  it('answers a bad request with no-store, so an error is never cached', async () => {
    const route = publicRoute(
      { cache: 'releaseKeyed', params: z.strictObject({ id: z.uuid() }) },
      () => Promise.resolve({}),
    );
    const response = await route(new Request('http://localhost/r/x'), context({ id: 'nope' }));
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
  });
});
