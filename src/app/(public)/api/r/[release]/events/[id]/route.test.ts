import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from './route';

const mocks = vi.hoisted(() => ({
  cached: vi.fn(),
  pinned: vi.fn(),
  event: vi.fn(),
}));

vi.mock('@/server/public/current-event', () => ({ getReleaseEvent: mocks.cached }));
vi.mock('@/server/public/deps', () => ({ pinnedRelease: mocks.pinned }));
vi.mock('@/server/public/events', () => ({ getEvent: mocks.event }));

const EVENT = '00000000-0000-4000-8000-000000000112';
const LIFE = '00000000-0000-4000-8000-000000000001';

const call = (query = '') =>
  GET(new Request(`https://example.test/x${query}`), {
    params: Promise.resolve({ release: '5', id: EVENT }),
  });

describe('GET /api/r/{release}/events/{id}', () => {
  beforeEach(() => {
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    mocks.cached.mockReset().mockResolvedValue({ release: 5 });
    mocks.pinned.mockReset().mockResolvedValue({ deps: 'deps', release: 'release-5' });
    mocks.event.mockReset().mockResolvedValue({ release: 5 });
  });

  it('reads the neutral view through the cached reader that warming fills', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(mocks.cached).toHaveBeenCalledWith(5, EVENT);
    expect(mocks.event).not.toHaveBeenCalled();
  });

  it('reads a perspective as itself, not from the cache of the neutral view', async () => {
    const response = await call(`?perspective=${LIFE}`);
    expect(response.status).toBe(200);
    expect(mocks.cached).not.toHaveBeenCalled();
    expect(mocks.event).toHaveBeenCalledWith('deps', 'release-5', EVENT, LIFE);
  });
});
