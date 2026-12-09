import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CACHE_CONTROL } from '@/server/helpers/cache-headers';
import { AppError } from '@/server/http';

import { GET } from './route';

const current = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/server/public/release', () => ({ getCurrentReleaseNumber: current.get }));

const A = '00000000-0000-4000-8000-00000000000a';

const call = (path: string, rest?: string[]) =>
  GET(new Request(`https://example.test/latest${path}`), {
    params: Promise.resolve(rest === undefined ? {} : { rest }),
  });

beforeEach(() => {
  current.get.mockReset();
  current.get.mockResolvedValue({ release: 12 });
});

describe('/latest', () => {
  it('sends the reader to the same page and query in the live release', async () => {
    const response = await call(`/lives/${A}/read?as=${A}&dates=ce`, ['lives', A, 'read']);
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe(`/r/12/lives/${A}/read?as=${A}&dates=ce`);
  });

  it('forwards the address of reader v2 like any other page', async () => {
    const response = await call(`/v2/lives/${A}/read/${A}?order=time&as=everyone`, [
      'v2',
      'lives',
      A,
      'read',
      A,
    ]);
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe(
      `/r/12/v2/lives/${A}/read/${A}?order=time&as=everyone`,
    );
  });

  it('keeps a query exactly as it was written, commas and all', async () => {
    const response = await call(`/weave?entities=${A},${A}&mode=lanes`, ['weave']);
    expect(response.headers.get('Location')).toBe(`/r/12/weave?entities=${A},${A}&mode=lanes`);
  });

  it('is never stored, since the live release changes', async () => {
    const response = await call('/weave', ['weave']);
    expect(response.headers.get('Cache-Control')).toBe(CACHE_CONTROL.noStore);
  });

  it('is a 404 for no page, or a path that is not made of ids and names', async () => {
    for (const rest of [undefined, [], ['..'], ['%2e%2e', 'x'], ['a/b'], ['x?y']]) {
      const response = await call('/x', rest);
      expect(response.status).toBe(404);
    }
    expect(current.get).not.toHaveBeenCalled();
  });

  it('is a 404 before the first release, and says so in the usual shape', async () => {
    current.get.mockRejectedValue(new AppError('not_found', 'Not found.'));
    const response = await call('/weave', ['weave']);
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});
