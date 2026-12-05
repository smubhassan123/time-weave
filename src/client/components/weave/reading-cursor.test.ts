import { describe, expect, it } from 'vitest';

import { layoutWeave } from './layout';
import { addressCursor, anchorEvent, lineYear, readingAt } from './reading-cursor';
import type { Moment } from './reading-cursor';
import { between, comparison, day, event, exact, id } from './testing/builders';

const world = comparison({
  lives: [{ n: 1, born: between(-50, -49), died: between(2000, 2001) }],
  events: [
    event({ n: 10, title: 'The meeting', start: exact(1000) }),
    event({ n: 11, title: 'The council', start: exact(1500) }),
  ],
  parts: [
    [1, 10],
    [1, 11],
  ],
});
const layout = layoutWeave(world, new Set(), { zoom: 90 });
const { scale, marks } = layout;
const at = (days: number) => scale.toPx(day(days));
const view = (y: number, extra: { eventId?: string | null; moment?: Moment | null } = {}) =>
  readingAt({ y, scale, marks, eventId: extra.eventId ?? null, moment: extra.moment ?? null });

describe('readingAt', () => {
  it('is the start of the day the line is on, when nothing was picked', () => {
    const first = view(at(1200));
    expect(first).toMatchObject({ kind: 'instant' });
    // The line is on that day, and a line within the day asks the same question.
    expect(first).toEqual({ kind: 'instant', at: day(1200) });
    expect(view(at(1200) + 0.2)).toEqual(first);
    expect(view(at(1201))).toEqual({ kind: 'instant', at: day(1201) });
  });

  it('is the event the line was put on, while it is still there', () => {
    expect(view(at(1000), { eventId: id(10) })).toEqual({ kind: 'event', eventId: id(10) });
    expect(view(at(1200), { eventId: id(10) })).toMatchObject({ kind: 'instant' });
  });

  it('is the date or the year the line was put on, while it is still there', () => {
    const date: Moment = { kind: 'instant', at: day(1200) };
    expect(view(at(1200) + 1, { moment: date })).toEqual(date);
    expect(view(at(1210), { moment: date })).toMatchObject({ kind: 'instant', at: day(1210) });

    const year: Moment = { kind: 'span', from: day(1100), to: day(1450) };
    expect(view(at(1200), { moment: year })).toEqual(year);
    expect(view(at(1600), { moment: year })).toMatchObject({ kind: 'instant' });
    // The event wins over a moment, as the more precise cursor.
    const other: Moment = { kind: 'span', from: day(900), to: day(1100) };
    expect(view(at(1000), { moment: other, eventId: id(10) })).toEqual({
      kind: 'event',
      eventId: id(10),
    });
  });
});

describe('lineYear', () => {
  it('names the year of the line in both calendars', () => {
    expect(lineYear(scale, at(0))).toEqual({ ah: '1 AH', ce: '622 CE' });
  });
});

describe('addressCursor', () => {
  const instant = { kind: 'instant', at: day(1200) } as const;
  const span = { kind: 'span', from: day(1000), to: day(1365) } as const;

  it('is the event the line settled on', () => {
    expect(addressCursor({ kind: 'event', eventId: id(10) }, id(11))).toEqual({ eventId: id(10) });
  });

  it('is the date or span the line settled at, not the event it was once put on', () => {
    expect(addressCursor(instant, id(10))).toEqual({ date: day(1200) });
    expect(addressCursor(span, id(10))).toEqual({ date: `${day(1000)}..${day(1365)}` });
  });

  it('is the event the weave opened at until the line has settled', () => {
    expect(addressCursor(null, id(10))).toEqual({ eventId: id(10) });
    expect(addressCursor(null, null)).toEqual({});
  });
});

describe('the address anchor', () => {
  const instant = { kind: 'instant', at: day(1200) } as const;
  const meeting = { eventId: id(10) };

  it('holds a line on no event to the event on or above it, by id, in place of its date', () => {
    expect(addressCursor(instant, null, id(10))).toEqual({ eventId: id(10) });
    expect(anchorEvent({ mark: meeting, place: 'above' }, false)).toBe(id(10));
    expect(anchorEvent({ mark: meeting, place: 'definitely' }, false)).toBe(id(10));
  });

  it('keeps the date when no event is above the line, or when the reader chose the date', () => {
    expect(anchorEvent({ mark: meeting, place: 'below' }, false)).toBeNull();
    expect(anchorEvent(null, false)).toBeNull();
    expect(anchorEvent({ mark: meeting, place: 'above' }, true)).toBeNull();
    expect(addressCursor(instant, null, anchorEvent(null, false))).toEqual({ date: day(1200) });
  });

  it('never takes the place of the event the line settled on', () => {
    expect(addressCursor({ kind: 'event', eventId: id(11) }, null, id(10))).toEqual({
      eventId: id(11),
    });
  });
});
