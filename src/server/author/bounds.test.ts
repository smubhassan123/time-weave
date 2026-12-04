import { describe, expect, it } from 'vitest';

import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { endpointDateAt, occurrenceDateAt, span } from '@/server/release/testing/rules';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { boundsFrom, pathTimingFrom } from './bounds';
import { authorRepositories } from './testing/author-repositories';

const [ALI, ALI_LIFE] = [id(1), id(2)] as const;
const [HIJRA, BADR] = [id(10), id(11)] as const;

const YEAR = 365 * 86_400;

function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.rule(id(20), beforeRule(HIJRA, BADR));
  return memory;
}

const boundsOf = (memory: MemoryRelease, eventId: string, entityId?: string) =>
  boundsFrom(authorRepositories(memory), {
    eventId,
    ...(entityId === undefined ? {} : { entityId }),
  });

describe('the bounds of an event', () => {
  it('words the dates the rules give, as the reading page does', async () => {
    const memory = world();
    memory.rule(id(21), occurrenceDateAt(HIJRA, span(String(622 * YEAR), String(623 * YEAR))));
    const bounds = await boundsOf(memory, HIJRA);
    expect(bounds).toMatchObject({ status: 'available', age: null });
    expect(bounds.status === 'available' && bounds.dates).toEqual({
      ah: expect.any(String) as string,
      ce: expect.any(String) as string,
    });
  });

  it('gives no dates to an event the rules leave unbounded: a missing date stays missing', async () => {
    expect(await boundsOf(world(), BADR)).toEqual({ status: 'available', dates: null, age: null });
  });

  it('says a draft event is not part of the next release', async () => {
    const memory = world();
    memory.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    expect(await boundsOf(memory, id(12))).toEqual({ status: 'draft' });
  });

  it('is unavailable while the data has a problem or the rules contradict', async () => {
    const memory = world();
    memory.rule(id(21), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('0', '1')));
    memory.rule(id(22), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('5', '6')));
    expect(await boundsOf(memory, HIJRA)).toEqual({
      status: 'unavailable',
      reason: 'contradiction',
    });

    const invalid = world();
    invalid.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    invalid.rule(id(23), beforeRule(HIJRA, id(12)));
    expect(await boundsOf(invalid, HIJRA)).toEqual({ status: 'unavailable', reason: 'validation' });
  });

  it('gives no age to someone whose life the rules leave unplaced', async () => {
    const memory = world();
    memory.rule(id(21), occurrenceDateAt(HIJRA, span(String(622 * YEAR), String(623 * YEAR))));
    expect(await boundsOf(memory, HIJRA, ALI)).toMatchObject({ status: 'available', age: null });
  });

  it('words the age of someone whose birth and the event are both dated', async () => {
    const memory = world();
    memory.rule(
      id(21),
      endpointDateAt(
        { eventId: ALI_LIFE, endpoint: 'start' },
        span(String(600 * YEAR), String(601 * YEAR)),
      ),
    );
    memory.rule(id(22), occurrenceDateAt(HIJRA, span(String(630 * YEAR), String(631 * YEAR))));
    memory.participation(id(30), {
      entityId: ALI,
      eventId: HIJRA,
      roleKey: 'participant',
      roleLabel: null,
      headline: null,
      narrative: null,
      editorialOrder: 0,
      impliedRulesEnabled: false,
    });
    const bounds = await boundsOf(memory, HIJRA, ALI);
    expect(bounds.status === 'available' && bounds.age).toEqual({
      lunar: expect.stringContaining('Age') as string,
      solar: expect.stringContaining('Age') as string,
    });
  });
});

describe('the timing of the events for the path editor', () => {
  const timingOf = (memory: MemoryRelease) => pathTimingFrom(authorRepositories(memory));

  it('lists the windows of every event of the next release, and none for a draft', async () => {
    const memory = world();
    memory.rule(id(21), occurrenceDateAt(HIJRA, span(String(622 * YEAR), String(623 * YEAR))));
    memory.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });

    const timing = await timingOf(memory);

    expect(timing.status).toBe('available');
    const events = timing.status === 'available' ? timing.events : [];
    expect(events.map((event) => event.eventId).sort()).toEqual([ALI_LIFE, BADR, HIJRA].sort());
    const hijra = events.find((event) => event.eventId === HIJRA);
    expect(hijra?.start.lower).not.toBeNull();
    // The Hijra is before Badr, so Badr's start is bounded only from below by the Hijra's.
    expect(events.find((event) => event.eventId === BADR)?.start.upper).toBeNull();
  });

  it('is unavailable while the data has a problem or the rules contradict', async () => {
    const memory = world();
    memory.rule(id(21), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('0', '1')));
    memory.rule(id(22), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, span('5', '6')));
    expect(await timingOf(memory)).toEqual({ status: 'unavailable', reason: 'contradiction' });
  });
});
