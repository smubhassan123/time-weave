import { beforeAll, describe, expect, it } from 'vitest';

import { getHadithView, getPassageView, getSurahView } from './passage-views';
import {
  BADR,
  HIJRA,
  PASSAGE_ANFAL,
  PASSAGE_BADR,
  PERIOD,
  UNKNOWN_A,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

describe('a surah as a reader sees it', () => {
  it('lists the passages in ayah order, with the dates of their events', async () => {
    const view = await getSurahView(scenario.deps, scenario.release, 8);
    expect(view.passages.map((passage) => passage.referenceText)).toEqual(['8:1-4', '8:9']);
    const badr = view.passages.find((passage) => passage.id === PASSAGE_BADR);
    expect(badr?.events).toHaveLength(1);
    expect(badr?.events[0]).toMatchObject({
      relation: 'revealed_during',
      event: { id: BADR, title: 'The Battle of Badr' },
    });
    expect(badr?.events[0]?.dates).not.toBeNull();
  });

  it('lists the events of a passage in time order, and an undated one last with no dates', async () => {
    const view = await getSurahView(scenario.deps, scenario.release, 8);
    const anfal = view.passages.find((passage) => passage.id === PASSAGE_ANFAL);
    expect(anfal?.events.map((link) => link.event.id)).toEqual([HIJRA, BADR, UNKNOWN_A]);
    const [hijra, badr, unknown] = anfal?.events ?? [];
    expect(hijra?.dates).not.toBeNull();
    expect(badr?.dates).not.toBeNull();
    // Never a midpoint or a made-up date: the event has none.
    expect(unknown?.dates).toBeNull();
  });

  it('says only the title of an event, so a page links it and words its dates itself', async () => {
    const view = await getSurahView(scenario.deps, scenario.release, 8);
    expect(Object.keys(view.passages[0]?.events[0]?.event ?? {}).sort()).toEqual(['id', 'title']);
  });

  it('names the era of a passage placed only in a phase, with the era event when the release has it', async () => {
    const view = await getSurahView(scenario.deps, scenario.release, 62);
    expect(view.passages[0]).toMatchObject({
      events: [],
      era: { key: 'medinan-phase', name: 'Medinan phase', event: { id: PERIOD } },
    });
  });

  it('is a 404 for a number that is not a surah, like the API', async () => {
    await expect(getSurahView(scenario.deps, scenario.release, 115)).rejects.toMatchObject({
      code: 'not_found',
    });
  });
});

describe('a hadith collection as a reader sees it', () => {
  it('lists its hadith with the events they were said during', async () => {
    const view = await getHadithView(scenario.deps, scenario.release, 'bukhari');
    expect(view.collection).toMatchObject({ key: 'bukhari', nameEn: 'Bukhārī' });
    expect(view.passages.map((passage) => passage.referenceText)).toEqual(['Bukhārī 1']);
    expect(view.passages[0]?.events[0]).toMatchObject({
      relation: 'said_during',
      event: { id: HIJRA, title: 'The Hijra' },
    });
  });
});

describe('one passage as a reader sees it', () => {
  it('has its source, its note, and its events with dates', async () => {
    const view = await getPassageView(scenario.deps, scenario.release, PASSAGE_BADR);
    expect(view.collection).toBeNull();
    expect(view.passage.source).toMatchObject({ title: 'Sira' });
    expect(view.passage.noteHtml).toContain('Revealed as the army met.');
    expect(view.passage.events.map((link) => link.event.id)).toEqual([BADR]);
  });

  it('names the collection of a hadith, to go back to it', async () => {
    const [intentions] = (await getHadithView(scenario.deps, scenario.release, 'bukhari')).passages;
    const view = await getPassageView(scenario.deps, scenario.release, intentions?.id ?? '');
    expect(view.collection).toMatchObject({ key: 'bukhari', nameEn: 'Bukhārī' });
  });
});
