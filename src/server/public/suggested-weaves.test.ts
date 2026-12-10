import { describe, expect, it } from 'vitest';

import type { PublishedRelease } from '@/server/repo/public-release';

import type { PublicDeps } from './deps';
import { MIN_SHARED_EVENTS, getSuggestedWeaves } from './suggested-weaves';

const names: Record<string, string> = {
  m: 'Muhammad',
  a: 'Abū Bakr',
  u: 'ʿUmar',
  z: 'Zayd',
  q: 'Quraysh',
};
const types: Record<string, string> = {
  m: 'person',
  a: 'person',
  u: 'person',
  z: 'person',
  q: 'group',
};

/** A release whose lives took part in events: `events[event]` lists who was there. */
function release(events: Record<string, readonly string[]>, entityTypes?: readonly 'person'[]) {
  const participations = Object.entries(events).flatMap(([event_id, people]) =>
    people.map((entity_id) => ({ entity_id, event_id })),
  );
  const deps = {
    repos: {
      content: {
        releasedEntities: () =>
          Promise.resolve(
            Object.entries(names).map(([id, name]) => ({
              id,
              entity_type: types[id],
              version: { display_name: name },
            })),
          ),
        participations: () => Promise.resolve(participations),
      },
    },
  } as unknown as PublicDeps;
  return getSuggestedWeaves(deps, { number: 4 } as PublishedRelease, entityTypes);
}

describe('the suggested weaves of a release', () => {
  it('ranks the pairs by the events they share, with the names of both lives', async () => {
    const suggested = await release({
      e1: ['m', 'a', 'u'],
      e2: ['m', 'a', 'u'],
      e3: ['m', 'a', 'u'],
      e4: ['m', 'a'],
      e5: ['m', 'z'],
    });
    expect(suggested.release).toBe(4);
    expect(
      suggested.weaves.map((weave) => [weave.lives.map((life) => life.name), weave.shared]),
    ).toEqual([
      // The life in more events leads its pair.
      [['Muhammad', 'Abū Bakr'], 4],
      [['Abū Bakr', 'ʿUmar'], 3],
      [['Muhammad', 'ʿUmar'], 3],
    ]);
  });

  it('skips a pair with fewer than three shared events', async () => {
    expect(MIN_SHARED_EVENTS).toBe(3);
    const suggested = await release({ e1: ['m', 'a'], e2: ['m', 'a'], e3: ['m', 'z'] });
    expect(suggested.weaves).toEqual([]);
  });

  it('counts an event once for a life with two parts in it', async () => {
    const suggested = await release({ e1: ['m', 'm', 'a'], e2: ['m', 'a', 'a'], e3: ['m', 'a'] });
    expect(suggested.weaves.map((weave) => weave.shared)).toEqual([3]);
  });

  it('pairs the groups too, as the Weaves page always has, unless it asks for people only', async () => {
    const events = {
      e1: ['m', 'q', 'a'],
      e2: ['m', 'q', 'a'],
      e3: ['m', 'q', 'a'],
      e4: ['m', 'q'],
    };
    const everyone = await release(events);
    expect(everyone.weaves.map((weave) => weave.lives.map((life) => life.name))).toContainEqual([
      'Muhammad',
      'Quraysh',
    ]);
    const people = await release(events, ['person']);
    expect(people.weaves.map((weave) => weave.lives.map((life) => life.name))).toEqual([
      ['Muhammad', 'Abū Bakr'],
    ]);
    expect(people.weaves.map((weave) => weave.shared)).toEqual([3]);
  });
});
