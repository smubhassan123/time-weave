import { afterEach, describe, expect, it, vi } from 'vitest';

import { PREVIEW_RELEASE } from '@/shared/model';

import { publicApi } from './public-api';

const EVENT = '00000000-0000-4000-8000-0000000000e1';
const ALI = '00000000-0000-4000-8000-0000000000a1';

function stubFetch(body: unknown) {
  const fetch = vi.fn((_path: string, _init?: RequestInit) =>
    Promise.resolve(new Response(JSON.stringify(body))),
  );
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

describe('publicApi for the preview', () => {
  it('calls the preview address of the author instead of a release', async () => {
    const fetch = stubFetch({ nope: true });
    await publicApi.event(PREVIEW_RELEASE, EVENT, ALI);
    await publicApi.participants(PREVIEW_RELEASE, EVENT, { role: 'combatant' });
    await publicApi.crossSection(PREVIEW_RELEASE, [ALI], `event:${EVENT}`, 'solar');
    const paths = fetch.mock.calls.map(([path]) => path);
    expect(paths[0]).toBe(`/author/preview/api/events/${EVENT}?perspective=${ALI}`);
    expect(paths[1]).toBe(`/author/preview/api/events/${EVENT}/participants?role=combatant`);
    expect(paths[2]).toMatch(/^\/author\/preview\/api\/cross-section\?/);
  });
});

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

const bounds = { lower: '0', lowerInclusive: true, upper: '0', upperInclusive: true };
const event = {
  release: 3,
  perspective: null,
  event: {
    id: EVENT,
    slug: 'badr',
    title: 'Battle of Badr',
    titleAr: null,
    kind: 'momentary',
    displayClass: 'event',
    summary: null,
    bodyHtml: null,
    look: 'default',
    attachments: [],
    place: null,
    timing: { start: bounds, end: bounds, status: 'exact', basis: 'source', explanationId: null },
    explanations: [],
    sources: [],
    passages: [],
  },
  participants: { items: [], entities: [], total: 0, nextCursor: null },
  composition: { people: 0, groups: 0, roles: [] },
};

describe('publicApi.event', () => {
  it('asks for the event as it is, and as someone when a perspective is given', async () => {
    const fetch = stubFetch(event);
    const neutral = await publicApi.event(3, EVENT);
    expect(neutral.ok).toBe(true);
    expect(fetch).toHaveBeenLastCalledWith(`/api/r/3/events/${EVENT}`, {
      method: 'GET',
      cache: 'no-store',
    });

    await publicApi.event(3, EVENT, ALI);
    expect(fetch).toHaveBeenLastCalledWith(`/api/r/3/events/${EVENT}?perspective=${ALI}`, {
      method: 'GET',
      cache: 'no-store',
    });
  });

  it('returns a typed error for an answer that is not an event', async () => {
    stubFetch({ nope: true });
    expect(await publicApi.event(3, EVENT)).toMatchObject({
      ok: false,
      error: { code: 'invalid_response' },
    });
  });
});

describe('publicApi.crossSection', () => {
  const answer = {
    release: 3,
    at: `event:${EVENT}`,
    ages: 'lunar',
    entries: [],
    events: [],
    nearest: null,
  };

  it('asks for the lives at the moment, escaped, in the order given', async () => {
    const fetch = stubFetch(answer);
    const result = await publicApi.crossSection(3, [ALI, EVENT], `event:${EVENT}`, 'solar');
    expect(fetch).toHaveBeenCalledWith(
      `/api/r/3/cross-section?entities=${ALI}%2C${EVENT}&at=event%3A${EVENT}&ages=solar`,
      { method: 'GET', cache: 'no-store' },
    );
    expect(result.ok).toBe(true);
  });

  it('writes a span of dates as the route reads it', async () => {
    const fetch = stubFetch({ ...answer, at: 'date:0..86400' });
    await publicApi.crossSection(3, [ALI], 'date:0..86400', 'lunar');
    expect(fetch).toHaveBeenCalledWith(
      `/api/r/3/cross-section?entities=${ALI}&at=date%3A0..86400&ages=lunar`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    );
  });

  it('returns a typed error for an answer that is not a cross-section', async () => {
    stubFetch({ nope: true });
    const result = await publicApi.crossSection(3, [ALI], `event:${EVENT}`, 'lunar');
    expect(result).toMatchObject({ ok: false, error: { code: 'invalid_response' } });
  });
});
