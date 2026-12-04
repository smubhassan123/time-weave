import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CACHE_CONTROL } from '@/server/helpers/cache-headers';
import { AppError } from '@/server/http';

import { GET } from './route';

const current = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/server/public/release', () => ({ getCurrentReleaseNumber: current.get }));

beforeEach(() => {
  current.get.mockReset();
  current.get.mockResolvedValue({ release: 12 });
});

describe('/search', () => {
  it('sends the reader to the search page of the live release, keeping the query as written', async () => {
    const response = await GET(new Request('https://example.test/search?q=al-%E1%B9%A2iddiq'));
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe('/r/12/search?q=al-%E1%B9%A2iddiq');
    expect(response.headers.get('Cache-Control')).toBe(CACHE_CONTROL.noStore);
  });

  it('is a 404 before the first release', async () => {
    current.get.mockRejectedValue(new AppError('not_found', 'Not found.'));
    expect((await GET(new Request('https://example.test/search'))).status).toBe(404);
  });
});
