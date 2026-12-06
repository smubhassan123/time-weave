import { describe, expect, it } from 'vitest';

import type { PublicResolvedEvent } from '@/server/repo/public-timing';

import { boundRuns } from './life-order';

const bounds = (lower: string | null, upper: string | null) => ({
  lower,
  lowerInclusive: lower !== null,
  upper,
  upperInclusive: false,
});
const life = bounds('570', '630');

const event = (
  eventId: string,
  lower: string | null,
  upper: string | null,
): PublicResolvedEvent => ({
  componentResultId: 'component',
  eventId,
  start: bounds(lower, upper),
  end: bounds(lower, upper),
  startKind: lower === null ? 'upper_only' : 'bounded',
  endKind: upper === null ? 'lower_only' : 'bounded',
  possibleExtent: bounds(lower, upper),
});

const order = (events: PublicResolvedEvent[]) =>
  boundRuns(events, new Map(), life).map((run) => run.map((one) => one.eventId));

describe('the bounds a life’s events are read by', () => {
  it('reads a side the window leaves open as the life’s, so an open event never leads the life', () => {
    // "Open" is known only to start before 628 and end after 570: its window is open both ways.
    const runs = order([
      event('open', null, null),
      event('birth', '570', '571'),
      event('wide', '570', '630'),
    ]);
    expect(runs).toEqual([['birth'], ['open', 'wide']]);
  });

  it('puts an event open at the end after those that end, when the life is open too', () => {
    const runs = boundRuns(
      [event('open-ended', '600', null), event('closed', '600', '610')],
      new Map(),
      bounds('570', null),
    ).map((run) => run.map((one) => one.eventId));
    expect(runs).toEqual([['closed'], ['open-ended']]);
  });
});
