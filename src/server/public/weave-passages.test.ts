import { beforeAll, describe, expect, it } from 'vitest';

import {
  BADR,
  HIJRA,
  PASSAGE_ANFAL,
  PASSAGE_BADR,
  PASSAGE_INTENTIONS,
  PASSAGE_JUMUAH,
  PERIOD,
  UNKNOWN_A,
  createScenario,
} from './testing/memory-public';
import type { Scenario } from './testing/memory-public';
import { getWeavePassages } from './weave-passages';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const read = () => getWeavePassages(scenario.deps, scenario.release);

describe('the passages the weave places', () => {
  it('lists the released passages by reference, the Quran first, and leaves out one that is not ready', async () => {
    const { passages } = await read();
    expect(passages.map((passage) => [passage.id, passage.referenceText])).toEqual([
      [PASSAGE_ANFAL, '8:1-4'],
      [PASSAGE_BADR, '8:9'],
      [PASSAGE_JUMUAH, '62:9'],
      [PASSAGE_INTENTIONS, 'Bukhārī 1'],
    ]);
  });

  it('places a passage at the events it was revealed or said during, and an "about" link places nothing', async () => {
    const { passages } = await read();
    const eventsOf = (id: string) => passages.find((passage) => passage.id === id)?.eventIds;
    // The spoils verses are revealed during an undated event and are about Badr and the Hijra.
    expect(eventsOf(PASSAGE_ANFAL)).toEqual([UNKNOWN_A]);
    expect(eventsOf(PASSAGE_BADR)).toEqual([BADR]);
    expect(eventsOf(PASSAGE_INTENTIONS)).toEqual([HIJRA]);
  });

  it('puts a passage that is placed in an era across the era’s period event', async () => {
    const { passages, events } = await read();
    const jumuah = passages.find((passage) => passage.id === PASSAGE_JUMUAH);
    expect(jumuah).toMatchObject({
      eventIds: [],
      era: { key: 'medinan-phase', name: 'Medinan phase', eventId: PERIOD },
    });
    expect(events.find((event) => event.id === PERIOD)).toMatchObject({
      displayClass: 'period',
    });
  });

  it('gives the events with their timing, and the unplaced one without bounds', async () => {
    const { events } = await read();
    expect(events.map((event) => event.id).sort()).toEqual([BADR, HIJRA, PERIOD, UNKNOWN_A].sort());
    expect(events.find((event) => event.id === HIJRA)?.timing.status).toBe('exact');
    expect(events.find((event) => event.id === UNKNOWN_A)?.timing.status).toBe('unbounded');
  });

  it('tags every event a passage is tied to by any relation, once', async () => {
    const { taggedEventIds } = await read();
    expect([...taggedEventIds].sort()).toEqual([BADR, HIJRA, UNKNOWN_A].sort());
  });
});
