import { beforeAll, describe, expect, it, vi } from 'vitest';

import { CACHE_CONTROL } from '@/server/helpers/cache-headers';
import {
  ALI,
  BADR,
  BIG,
  CAROL,
  HIJRA,
  LIFE_OF_ALI_PATH,
  PASSAGE_BADR,
  PASSAGE_DRAFT,
  createScenario,
} from '@/server/public/testing/memory-public';
import type { PublicRepos } from '@/server/repo/public-reads';

import { GET as comparison } from './r/[release]/comparison/route';
import { GET as crossSection } from './r/[release]/cross-section/route';
import { GET as contents } from './r/[release]/entities/[id]/contents/route';
import { GET as entity } from './r/[release]/entities/[id]/route';
import { GET as participants } from './r/[release]/events/[id]/participants/route';
import { GET as event } from './r/[release]/events/[id]/route';
import { GET as hadith } from './r/[release]/hadith/[collection]/route';
import { GET as hadithIndex } from './r/[release]/hadith/route';
import { GET as order } from './r/[release]/order/route';
import { GET as passage } from './r/[release]/passages/[id]/route';
import { GET as path } from './r/[release]/paths/[id]/route';
import { GET as surah } from './r/[release]/quran/[surah]/route';
import { GET as quran } from './r/[release]/quran/route';
import { GET as search } from './r/[release]/search/route';
import { GET as unplaced } from './r/[release]/unplaced/route';
import { GET as current } from './releases/current/route';

const held = vi.hoisted(() => ({ repos: undefined as undefined | PublicRepos }));

vi.mock('@/server/env', () => ({ serverEnv: () => ({ supabaseServiceRoleKey: 'a-test-key' }) }));
vi.mock('@/server/repo/public-reads', () => ({
  publicRepos: () => {
    const repos = held.repos;
    if (repos === undefined) {
      throw new Error('the scenario is not ready');
    }
    return repos;
  },
}));
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => Promise<unknown>) => fn,
  revalidateTag: vi.fn(),
}));

beforeAll(async () => {
  const { AppError } = await import('@/server/http');
  const scenario = await createScenario();
  held.repos = {
    ...scenario.deps.repos,
    release: (number) =>
      number === 1
        ? scenario.deps.repos.release(1)
        : Promise.reject(new AppError('not_found', 'That release does not exist.')),
  };
});

type Handler = typeof entity;
const call = (
  handler: Handler,
  params: Record<string, string>,
  query: Record<string, string> = {},
) =>
  handler(new Request(`https://example.test/x?${new URLSearchParams(query).toString()}`), {
    params: Promise.resolve(params),
  });

const releaseKeyed = CACHE_CONTROL.releaseKeyed;

describe('the public read routes', () => {
  it('answer anonymously, from the pinned release, with a cache that never revalidates', async () => {
    const cases: [string, Promise<Response>][] = [
      ['entity', call(entity, { release: '1', id: ALI })],
      ['contents', call(contents, { release: '1', id: ALI }, { order: 'time' })],
      ['event', call(event, { release: '1', id: BADR }, { perspective: ALI })],
      ['participants', call(participants, { release: '1', id: BIG })],
      ['comparison', call(comparison, { release: '1' }, { entities: ALI })],
      [
        'cross-section',
        call(crossSection, { release: '1' }, { entities: ALI, at: `event:${BADR}` }),
      ],
      ['order', call(order, { release: '1' }, { a: `${HIJRA}.start`, b: `${BADR}.start` })],
      ['unplaced', call(unplaced, { release: '1' }, { entities: CAROL })],
      ['search', call(search, { release: '1' }, { q: 'ali' })],
      ['path', call(path, { release: '1', id: LIFE_OF_ALI_PATH })],
      ['quran', call(quran, { release: '1' })],
      ['surah', call(surah, { release: '1', surah: '8' })],
      ['hadith index', call(hadithIndex, { release: '1' })],
      ['hadith', call(hadith, { release: '1', collection: 'bukhari' })],
      ['passage', call(passage, { release: '1', id: PASSAGE_BADR })],
    ];
    for (const [name, pending] of cases) {
      const response = await pending;
      expect(response.status, name).toBe(200);
      expect(response.headers.get('cache-control'), name).toBe(releaseKeyed);
      expect(response.headers.get('set-cookie'), name).toBeNull();
      expect(await response.json(), name).toMatchObject({ release: 1 });
    }
  });

  it('answer /releases/current with the revalidating policy', async () => {
    const response = await current(new Request('https://example.test/x'), {
      params: Promise.resolve({}),
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.currentRelease);
    expect(await response.json()).toEqual({ release: 1 });
  });

  it('refuse a release that is not a positive integer with 400, and never store the error', async () => {
    for (const release of ['0', '-1', '1.5', 'latest', '01x']) {
      const response = await call(entity, { release, id: ALI });
      expect(response.status, release).toBe(400);
      expect(response.headers.get('cache-control'), release).toBe(CACHE_CONTROL.noStore);
    }
  });

  it('refuse bad queries with 400', async () => {
    expect((await call(order, { release: '1' }, { a: 'nope', b: 'nope' })).status).toBe(400);
    expect((await call(contents, { release: '1', id: ALI }, { order: 'random' })).status).toBe(400);
    expect((await call(comparison, { release: '1' }, {})).status).toBe(400);
    expect(
      (await call(crossSection, { release: '1' }, { entities: ALI, at: 'date:5 AH' })).status,
    ).toBe(400);
    expect((await call(event, { release: '1', id: 'not-an-id' })).status).toBe(400);
    expect((await call(search, { release: '1' }, { q: 'x'.repeat(201) })).status).toBe(400);
  });

  it('answer a reading path with its steps in the author’s order, and 404 for one the release lacks', async () => {
    const found = await call(path, { release: '1', id: LIFE_OF_ALI_PATH });
    expect(await found.json()).toMatchObject({
      id: LIFE_OF_ALI_PATH,
      title: 'The life of Ali',
      items: [{ eventId: BADR }, { eventId: HIJRA }],
    });
    const missing = await call(path, { release: '1', id: HIJRA });
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
  });

  it('answer a published passage by its pinned address, and on the response of its event', async () => {
    const found = await call(passage, { release: '1', id: PASSAGE_BADR });
    expect(await found.json()).toMatchObject({
      release: 1,
      passage: { id: PASSAGE_BADR, referenceText: '8:9', events: [{ event: { id: BADR } }] },
    });
    const onEvent = await call(event, { release: '1', id: BADR });
    const onEventBody = (await onEvent.json()) as { event: { passages: { id: string }[] } };
    expect(onEventBody.event.passages.map((passage) => passage.id)).toContain(PASSAGE_BADR);
    const surahPage = await call(surah, { release: '1', surah: '8' });
    expect(await surahPage.json()).toMatchObject({ surah: { number: 8, passageCount: 2 } });
  });

  it('answer a surah, a collection, or a passage the release lacks with 404, not stored, and a bad key with 400', async () => {
    const missing = [
      call(surah, { release: '1', surah: '0' }),
      call(surah, { release: '1', surah: '115' }),
      call(hadith, { release: '1', collection: 'muslim' }),
      call(passage, { release: '1', id: PASSAGE_DRAFT }),
      call(passage, { release: '1', id: HIJRA }),
    ];
    for (const response of await Promise.all(missing)) {
      expect(response.status).toBe(404);
      expect(response.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
    }
    expect((await call(surah, { release: '1', surah: 'eight' })).status).toBe(400);
    expect((await call(hadith, { release: '1', collection: 'Bukhari 1' })).status).toBe(400);
    expect((await call(passage, { release: '1', id: 'not-an-id' })).status).toBe(400);
    expect((await call(quran, { release: '0' })).status).toBe(400);
    expect((await call(hadithIndex, { release: '0' })).status).toBe(400);
  });

  it('answer a search with the groups of the release, and a blank search with none', async () => {
    const found = await call(search, { release: '1' }, { q: 'ali' });
    expect(await found.json()).toMatchObject({
      query: 'ali',
      lives: [expect.objectContaining({ id: ALI, label: 'Ali' })],
    });
    expect(await (await call(search, { release: '1' })).json()).toMatchObject({
      query: '',
      lives: [],
      events: [],
    });
  });

  it('answer an unknown release or a life it does not pin with 404, not stored', async () => {
    const unknownRelease = await call(entity, { release: '999', id: ALI });
    expect(unknownRelease.status).toBe(404);
    expect(unknownRelease.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
    const unknownLife = await call(entity, { release: '1', id: HIJRA });
    expect(unknownLife.status).toBe(404);
    expect(unknownLife.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
    const unknownLifeAt = await call(
      crossSection,
      { release: '1' },
      { entities: HIJRA, at: `event:${BADR}` },
    );
    expect(unknownLifeAt.status).toBe(404);
    expect(unknownLifeAt.headers.get('cache-control')).toBe(CACHE_CONTROL.noStore);
  });

  it('answer a cursor replayed with other filters with 400, and a page of the filters with 200', async () => {
    const first = await call(participants, { release: '1', id: BIG }, { role: 'combatant' });
    expect(first.status).toBe(200);
    const body = (await first.json()) as { participants: { nextCursor: string } };
    const cursor = body.participants.nextCursor;
    const same = await call(participants, { release: '1', id: BIG }, { cursor, role: 'combatant' });
    expect(same.status).toBe(200);
    const other = await call(participants, { release: '1', id: BIG }, { cursor, role: 'witness' });
    expect(other.status).toBe(400);
    const tooLong = await call(participants, { release: '1', id: BIG }, { q: 'x'.repeat(101) });
    expect(tooLong.status).toBe(400);
  });

  it('answer a cursor that is not valid with 400', async () => {
    const response = await call(participants, { release: '1', id: BIG }, { cursor: 'junk' });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: 'bad_request' } });
  });
});
