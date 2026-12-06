import { describe, expect, it } from 'vitest';

import type { NumrangeBounds } from '@/shared/model';

import {
  datesOfStep,
  earlierNotes,
  inTimelineOrder,
  spanOfStep,
  surelyBefore,
  timingOfEvents,
  windowOfSpan,
} from './path-timing';
import type { TimingOfEvents } from './path-timing';
import { ALI_LIFE_ID, BADR_ID, HIJRA_ID, UHUD_ID, closed, timingOf } from './testing/paths';

// Axis seconds: the Hijra in 622 CE, Badr in 624, Uhud in 625.
const HIJRA_DAY = '-42538000000';
const BADR_DAY = '-42475000000';
const UHUD_DAY = '-42444000000';

const timing = timingOf({
  [HIJRA_ID]: [HIJRA_DAY, HIJRA_DAY],
  [BADR_ID]: [BADR_DAY, BADR_DAY],
  [UHUD_ID]: [UHUD_DAY, UHUD_DAY],
});

const step = (eventId: string, endpoint: 'start' | 'end' | null = null) => ({ eventId, endpoint });

describe('reading the timing', () => {
  it('has windows when it is available and none when it is not', () => {
    const start = closed('1', '2');
    const end = closed('3', '4');
    const available = timingOfEvents({
      status: 'available',
      events: [{ eventId: HIJRA_ID, start, end }],
    });
    expect(available.get(HIJRA_ID)).toEqual({ start, end });
    expect(timingOfEvents({ status: 'unavailable', reason: 'validation' }).size).toBe(0);
  });

  it('spans a whole event from its start to its end, and one end of it alone', () => {
    const windows: TimingOfEvents = new Map([
      [HIJRA_ID, { start: closed('0', '10'), end: closed('20', '30') }],
    ]);
    const whole = spanOfStep(windows, step(HIJRA_ID));
    expect(whole && windowOfSpan(whole)).toEqual(closed('0', '30'));
    const birth = spanOfStep(windows, step(HIJRA_ID, 'start'));
    expect(birth && windowOfSpan(birth)).toEqual(closed('0', '10'));
    expect(spanOfStep(windows, step(BADR_ID))).toBeNull();
  });

  it('words the dates of a step in both calendars, and says nothing for an unsolved event', () => {
    expect(datesOfStep(timing, step(HIJRA_ID))).toEqual({
      // The Hijra falls before 1 AH, which has no Hijri words.
      ah: null,
      ce: expect.stringContaining('CE') as string,
    });
    expect(datesOfStep(timing, step(ALI_LIFE_ID, 'start'))).toBeNull();
  });
});

describe('when one step is surely earlier than another', () => {
  const span = (lower: string | null, upper: string | null, inclusive = true) => {
    const bounds: NumrangeBounds = {
      lower,
      lowerInclusive: inclusive,
      upper,
      upperInclusive: inclusive,
    };
    return { first: bounds, last: bounds };
  };

  it('is so when the latest end is before the earliest start', () => {
    expect(surelyBefore(span('0', '5'), span('6', '9'))).toBe(true);
    expect(surelyBefore(span('0', '5'), span('5', '9'))).toBe(false);
    expect(surelyBefore(span('0', '7'), span('6', '9'))).toBe(false);
  });

  it('counts touching windows only when one side is open at that point', () => {
    expect(surelyBefore(span('0', '5', false), span('5', '9', false))).toBe(true);
    expect(surelyBefore(span('0', '5', true), span('5', '9', false))).toBe(true);
    expect(surelyBefore(span('0', '5', true), span('5', '9', true))).toBe(false);
  });

  it('says nothing when a side that matters has no bound', () => {
    expect(surelyBefore(span('0', null), span('6', '9'))).toBe(false);
    expect(surelyBefore(span('0', '5'), span(null, '9'))).toBe(false);
  });

  it('compares exactly, never by a midpoint', () => {
    // The windows overlap by one day: 100 to 200 against 199 to 300 (midpoints 150 and 249.5).
    expect(surelyBefore(span('100', '200'), span('199', '300'))).toBe(false);
    expect(surelyBefore(span('100', '199'), span('199.5', '300'))).toBe(true);
  });
});

describe('the "earlier in time" note of each step', () => {
  it('names the step before it that it is surely earlier than', () => {
    // Uhud, then Badr (earlier than Uhud), then the Hijra (earlier than Badr).
    const steps = [step(UHUD_ID), step(BADR_ID), step(HIJRA_ID)];
    expect(earlierNotes(steps, timing)).toEqual([null, 1, 2]);
  });

  it('has none for steps in the order they happened', () => {
    expect(earlierNotes([step(HIJRA_ID), step(BADR_ID), step(UHUD_ID)], timing)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('has none for a step that is not in the plan, or that follows one', () => {
    const steps = [step(UHUD_ID), step(ALI_LIFE_ID, 'start'), step(HIJRA_ID)];
    expect(earlierNotes(steps, timing)).toEqual([null, null, null]);
  });

  it('follows the order, so moving a step needs no new read', () => {
    const steps = [step(HIJRA_ID), step(BADR_ID)];
    expect(earlierNotes(steps, timing)).toEqual([null, null]);
    expect(earlierNotes([...steps].reverse(), timing)).toEqual([null, 1]);
  });
});

describe('the workspace timeline order', () => {
  it('puts events by their earliest possible start, then by id', () => {
    expect(inTimelineOrder([UHUD_ID, HIJRA_ID, BADR_ID], timing)).toEqual([
      HIJRA_ID,
      BADR_ID,
      UHUD_ID,
    ]);
    const tied = timingOf({ b: ['0', '0'], a: ['0', '0'] });
    expect(inTimelineOrder(['b', 'a'], tied)).toEqual(['a', 'b']);
  });

  it('puts an event with no start bound last, by id, never guessing its place', () => {
    const open: TimingOfEvents = new Map([
      ['x', { start: { ...closed('0', '0'), lower: null }, end: closed('0', '0') }],
    ]);
    const all = new Map([...timing, ...open]);
    expect(inTimelineOrder(['x', UHUD_ID, 'unknown', HIJRA_ID], all)).toEqual([
      HIJRA_ID,
      UHUD_ID,
      'unknown',
      'x',
    ]);
  });
});
