import { describe, expect, it } from 'vitest';

import type { NumrangeBounds, PersonEvent } from '@/shared/model';

import type { TimingOfEvents } from './path-timing';
import { inTimeOrder } from './person-events';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const event = (n: number): PersonEvent => ({
  eventId: id(n),
  title: `Event ${String(n)}`,
  readiness: 'ready',
  archived: false,
  roles: ['Commander'],
  headlines: [],
  missing: { headline: true, narrative: true, source: true },
});

const window = (lower: string | null): NumrangeBounds => ({
  lower,
  lowerInclusive: true,
  upper: null,
  upperInclusive: false,
});

const timing = (starts: Record<number, string | null>): TimingOfEvents =>
  new Map(
    Object.entries(starts).map(([n, lower]) => [
      id(Number(n)),
      { start: window(lower), end: window(null) },
    ]),
  );

describe('inTimeOrder', () => {
  it('puts the earliest start first and the undated last, in the order they came', () => {
    const events = [event(1), event(2), event(3), event(4), event(5)];
    const ordered = inTimeOrder(events, timing({ 1: null, 2: '700', 3: '610', 5: '620' }));
    expect(ordered.map((row) => row.eventId)).toEqual([id(3), id(5), id(2), id(1), id(4)]);
  });

  it('keeps every event in its order while no dates are available', () => {
    const events = [event(2), event(1)];
    expect(inTimeOrder(events, new Map())).toEqual(events);
  });
});
