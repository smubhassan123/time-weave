import { beforeAll, describe, expect, it } from 'vitest';

import { AppError } from '@/server/http';
import {
  eventPassageSchema,
  hadithIndexResponseSchema,
  hadithResponseSchema,
  passageResponseSchema,
  quranResponseSchema,
  surahResponseSchema,
} from '@/shared/model';

import { getEvent } from './events';
import {
  getHadithCollection,
  getHadithIndex,
  getPassage,
  getQuran,
  getSurah,
  passagesOfEvent,
  SHORT_TRANSLATION_LENGTH,
} from './passages';
import {
  BADR,
  HIJRA,
  PASSAGE_ANFAL,
  PASSAGE_BADR,
  PASSAGE_DRAFT,
  PASSAGE_INTENTIONS,
  PASSAGE_JUMUAH,
  PERIOD,
  SOURCE,
  UNKNOWN_A,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const call = <T>(read: (deps: Scenario['deps'], release: Scenario['release']) => Promise<T>) =>
  read(scenario.deps, scenario.release);

const refused = async (pending: Promise<unknown>) => {
  const error: unknown = await pending.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(AppError);
  return error as AppError;
};

describe('the surahs of a release', () => {
  it('lists all 114, in order, with how many passages the release has of each (none is allowed)', async () => {
    const response = quranResponseSchema.parse(await call(getQuran));
    expect(response.release).toBe(1);
    expect(response.surahs.map((surah) => surah.number)).toEqual(
      Array.from({ length: 114 }, (_, index) => index + 1),
    );
    const counts = Object.fromEntries(
      response.surahs.flatMap((surah) =>
        surah.passageCount > 0 ? [[surah.number, surah.passageCount]] : [],
      ),
    );
    // The draft passage of surah 8 is not counted.
    expect(counts).toEqual({ 8: 2, 62: 1 });
    expect(response.surahs[7]).toMatchObject({
      number: 8,
      nameEn: 'al-Anfāl',
      ayahCount: 75,
      revelation: 'medinan',
    });
  });
});

describe('a surah', () => {
  it('lists its passages by first ayah, and leaves out a passage that is not ready', async () => {
    const response = surahResponseSchema.parse(
      await call((deps, release) => getSurah(deps, release, 8)),
    );
    expect(response.surah).toMatchObject({ number: 8, passageCount: 2 });
    // 8:1-4 comes before 8:9 whatever order the release function answered in.
    expect(response.passages.map((passage) => passage.referenceText)).toEqual(['8:1-4', '8:9']);
    expect(response.passages.map((passage) => passage.id)).toEqual([PASSAGE_ANFAL, PASSAGE_BADR]);
    expect(response.passages.map((passage) => passage.id)).not.toContain(PASSAGE_DRAFT);
  });

  it('orders the passages of one surah by last ayah when they start at the same one', async () => {
    const { content } = scenario.deps.repos;
    const base = (await content.releasedPassages(scenario.release, { ids: [PASSAGE_BADR] }))[0];
    expect(base).toBeDefined();
    if (base === undefined) {
      return;
    }
    const passage = (passageId: string, lastAyah: number) => ({
      ...base,
      passage_id: passageId,
      first_ayah: 5,
      last_ayah: lastAyah,
    });
    const deps = {
      ...scenario.deps,
      repos: {
        ...scenario.deps.repos,
        content: {
          ...content,
          releasedPassages: () =>
            Promise.resolve([
              passage(PASSAGE_JUMUAH, 9),
              passage(PASSAGE_ANFAL, 6),
              passage(PASSAGE_BADR, 7),
            ]),
        },
      },
    };
    const response = await getSurah(deps, scenario.release, 8);
    expect(response.passages.map((entry) => entry.reference)).toEqual([
      { kind: 'quran', surah: 8, firstAyah: 5, lastAyah: 6 },
      { kind: 'quran', surah: 8, firstAyah: 5, lastAyah: 7 },
      { kind: 'quran', surah: 8, firstAyah: 5, lastAyah: 9 },
    ]);
  });

  it('is empty for a surah the release has no passage of, and a 404 for a number that is not a surah', async () => {
    const empty = await call((deps, release) => getSurah(deps, release, 2));
    expect(empty).toMatchObject({ surah: { number: 2, passageCount: 0 }, passages: [] });
    for (const number of [0, 115, 999]) {
      expect((await refused(call((deps, release) => getSurah(deps, release, number)))).code).toBe(
        'not_found',
      );
    }
  });

  it('lists the events of a passage in time order, the undated ones last and still undated', async () => {
    const { passages } = await call((deps, release) => getSurah(deps, release, 8));
    const anfal = passages.find((passage) => passage.id === PASSAGE_ANFAL);
    // Linked in the order unknown, Badr, Hijra; the Hijra is the earliest and Badr follows it.
    expect(anfal?.events.map((link) => [link.event.id, link.relation])).toEqual([
      [HIJRA, 'about'],
      [BADR, 'about'],
      [UNKNOWN_A, 'revealed_during'],
    ]);
    expect(anfal?.events.map((link) => link.note)).toEqual([
      null,
      'The spoils of the battle',
      null,
    ]);
    const undated = anfal?.events[2]?.event.timing;
    expect(undated?.status).toBe('unbounded');
    expect(undated?.start).toMatchObject({ lower: null, upper: null });
    expect(anfal?.era).toBeNull();
  });

  it('gives a passage placed only in an era the era, with its event and timing', async () => {
    const { passages } = await call((deps, release) => getSurah(deps, release, 62));
    expect(passages).toHaveLength(1);
    expect(passages[0]).toMatchObject({
      id: PASSAGE_JUMUAH,
      events: [],
      era: {
        key: 'medinan-phase',
        name: 'Medinan phase',
        event: { id: PERIOD, displayClass: 'period', title: 'The Medinan period' },
      },
    });
    expect(passages[0]?.era?.event?.timing.status).toBe('lower_only');
  });
});

describe('the hadith collections of a release', () => {
  it('lists the ones with a passage in the release, by reading name, each with its count', async () => {
    const response = hadithIndexResponseSchema.parse(await call(getHadithIndex));
    expect(response.release).toBe(1);
    // Muslim has only a draft passage in the scenario, so it is not listed.
    expect(response.collections).toEqual([
      { key: 'bukhari', nameEn: 'Bukhārī', nameAr: 'صحيح البخاري', passageCount: 1 },
    ]);
  });

  it('is an empty list when the release has no hadith', async () => {
    const { deps, release } = scenario;
    const content = { ...deps.repos.content, releasedPassages: () => Promise.resolve([]) };
    const response = await getHadithIndex({ ...deps, repos: { ...deps.repos, content } }, release);
    expect(response.collections).toEqual([]);
  });
});

describe('a hadith collection', () => {
  it('lists its passages with their events', async () => {
    const response = hadithResponseSchema.parse(
      await call((deps, release) => getHadithCollection(deps, release, 'bukhari')),
    );
    expect(response.collection).toEqual({
      key: 'bukhari',
      nameEn: 'Bukhārī',
      nameAr: 'صحيح البخاري',
    });
    expect(response.passages).toHaveLength(1);
    expect(response.passages[0]).toMatchObject({
      id: PASSAGE_INTENTIONS,
      referenceText: 'Bukhārī 1',
      events: [{ relation: 'said_during', event: { id: HIJRA } }],
    });
  });

  it('is a 404 for a collection the release has no passage of, or that does not exist', async () => {
    for (const key of ['muslim', 'no-such-book']) {
      expect(
        (await refused(call((deps, release) => getHadithCollection(deps, release, key)))).code,
      ).toBe('not_found');
    }
  });
});

describe('one passage', () => {
  it('has its text, source, note, and events with their resolved timing', async () => {
    const response = passageResponseSchema.parse(
      await call((deps, release) => getPassage(deps, release, PASSAGE_BADR)),
    );
    expect(response.passage).toMatchObject({
      id: PASSAGE_BADR,
      kind: 'quran',
      referenceText: '8:9',
      translation: 'When you sought help',
      transliteration: null,
      source: { id: SOURCE, title: 'Sira' },
      noteSources: [],
      events: [{ relation: 'revealed_during', event: { id: BADR, title: 'The Battle of Badr' } }],
    });
    expect(response.passage.noteHtml).toContain('Revealed as the army met.');
    expect(response.passage.events[0]?.event.timing.status).toBe('lower_only');
  });

  it('is a 404 for a passage the release does not pin, a draft included', async () => {
    for (const id of [PASSAGE_DRAFT, BADR]) {
      expect((await refused(call((deps, release) => getPassage(deps, release, id)))).code).toBe(
        'not_found',
      );
    }
  });
});

describe('the passages on an event', () => {
  it('lists the ones tied to it, the Quran first by ayah, then hadith, with how each is tied', async () => {
    const response = await call((deps, release) => getEvent(deps, release, HIJRA, undefined));
    expect(response.event.passages.map((passage) => [passage.reference, passage.relation])).toEqual(
      [
        ['Qurʾān 8:1-4 · al-Anfāl', 'about'],
        ['Bukhārī 1', 'said_during'],
      ],
    );
    const badr = await call((deps, release) => getEvent(deps, release, BADR, undefined));
    // The draft passage of Badr is not listed.
    expect(badr.event.passages.map((passage) => [passage.id, passage.relation])).toEqual([
      [PASSAGE_ANFAL, 'about'],
      [PASSAGE_BADR, 'revealed_during'],
    ]);
  });

  it('shows the start of the translation, cut between words', async () => {
    const [anfal, intentions] = await call((deps, release) =>
      passagesOfEvent(deps, release, HIJRA),
    );
    expect(anfal?.translation).toBe('They ask you about the spoils');
    expect(intentions?.translation.endsWith('…')).toBe(true);
    expect(intentions?.translation.length).toBeLessThanOrEqual(SHORT_TRANSLATION_LENGTH + 1);
    expect(intentions?.translation.startsWith('Actions are by intentions')).toBe(true);
    expect(eventPassageSchema.parse(intentions)).toEqual(intentions);
  });

  it('is an empty list for an event no passage is tied to', async () => {
    expect(await call((deps, release) => passagesOfEvent(deps, release, PERIOD))).toEqual([]);
  });
});
