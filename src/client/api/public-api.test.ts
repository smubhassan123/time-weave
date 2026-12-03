import { afterEach, describe, expect, it, vi } from 'vitest';

import { publicApi } from './public-api';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const ALI = '00000000-0000-4000-8000-0000000000a1';

function stubFetch(body: unknown) {
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body))));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const page = {
  release: 3,
  eventId: EVENT,
  participants: { items: [], entities: [], total: 0, nextCursor: null },
};

describe('publicApi.participants', () => {
  it('asks for the first page with no query at all', async () => {
    const fetch = stubFetch(page);
    const result = await publicApi.participants(3, EVENT, {});
    expect(fetch).toHaveBeenCalledWith(`/api/r/3/events/${EVENT}/participants`, {
      method: 'GET',
      cache: 'no-store',
    });
    expect(result.ok).toBe(true);
  });

  it('sends the cursor with every filter it was made for, escaped', async () => {
    const fetch = stubFetch(page);
    await publicApi.participants(3, EVENT, {
      cursor: 'abc.def',
      role: 'combatant',
      q: 'abu bakr & co',
      exclude: ALI,
    });
    expect(fetch).toHaveBeenCalledWith(
      `/api/r/3/events/${EVENT}/participants?cursor=abc.def&role=combatant&q=abu+bakr+%26+co&exclude=${ALI}`,
      { method: 'GET', cache: 'no-store' },
    );
  });

  it('returns a typed error for an answer that is not a page', async () => {
    stubFetch({ nope: true });
    const result = await publicApi.participants(3, EVENT, {});
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid_response' } });
  });
});
