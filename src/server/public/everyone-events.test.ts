import { describe, expect, it } from 'vitest';

import { readYear } from '@/shared/calendar';
import type { NumrangeBounds } from '@/shared/model';

import { EVERYONE_NAMES, everyoneEventsIn } from './everyone-events';
import { eventsIn } from './release-timeline';
import type { ReleaseTimeline } from './release-timeline';

function years(from: number, to: number = from): NumrangeBounds {
  const first = readYear(`${String(from)} CE`, 'ce')?.window;
  const last = readYear(`${String(to)} CE`, 'ce')?.window;
  if (first === undefined || last === undefined) {
    throw new Error('not a year');
  }
  return {
    lower: first.lower,
    lowerInclusive: first.lowerInclusive,
    upper: last.upper,
    upperInclusive: last.upperInclusive,
  };
}

const timeline: ReleaseTimeline = {
  release: 4,
  names: { m: 'Muhammad', a: 'Abū Bakr', k: 'Khadījah', z: 'Zayd', u: 'ʿUmar' },
  honorifics: { a: 'companion' },
  events: [
    { id: 'e1', title: 'Before', extent: years(600), people: [] },
    { id: 'e2', title: 'Revelation', extent: years(610), people: ['m', 'k'] },
    { id: 'e3', title: 'Spread', extent: years(611, 613), people: ['z', 'u', 'm', 'a', 'k'] },
    { id: 'e4', title: 'Crossing', extent: years(609, 611), people: ['a'] },
    { id: 'e5', title: 'Later', extent: years(700), people: ['m'] },
  ],
};

describe('everyone’s events in a window', () => {
  const window = years(610, 622);

  it('lists the events inside first and those that only overlap after, each in the timeline’s order', () => {
    const { certain, maybe } = everyoneEventsIn(window, timeline);
    expect(certain.map((event) => event.id)).toEqual(['e2', 'e3']);
    expect(maybe.map((event) => event.id)).toEqual(['e4']);
  });

  it('counts the same events as the split the periods and ranges are counted by', () => {
    const split = eventsIn(window, timeline);
    const listed = everyoneEventsIn(window, timeline);
    expect(listed.certain.map((event) => event.id)).toEqual(split.certain.map((event) => event.id));
    expect(listed.maybe.map((event) => event.id)).toEqual(split.maybe.map((event) => event.id));
  });

  it('gives the date words, the title, and at most three people by name (alphabetical) with how many more', () => {
    const { certain, maybe } = everyoneEventsIn(window, timeline);
    expect(EVERYONE_NAMES).toBe(3);
    expect(certain[0]).toEqual({
      id: 'e2',
      title: 'Revelation',
      years: { ce: '610 CE', ah: null },
      names: [
        { name: 'Khadījah', honorificKey: null },
        { name: 'Muhammad', honorificKey: null },
      ],
      more: 0,
    });
    expect(certain[1]).toMatchObject({
      years: { ce: '611–613 CE', ah: null },
      names: [
        { name: 'Abū Bakr', honorificKey: 'companion' },
        { name: 'Khadījah', honorificKey: null },
        { name: 'Muhammad', honorificKey: null },
      ],
      more: 2,
    });
    expect(maybe[0]?.years).toEqual({ ce: '609–611 CE', ah: null });
  });

  it('is empty for a window with no events, and words an open side in full', () => {
    expect(everyoneEventsIn(years(800), timeline)).toEqual({ certain: [], maybe: [] });
    const upTo = { ...years(610), lower: null, lowerInclusive: false };
    expect(everyoneEventsIn(upTo, timeline).certain.map((event) => event.id)).toEqual(['e1', 'e2']);
  });
});
