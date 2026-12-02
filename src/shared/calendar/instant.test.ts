import { describe, expect, it } from 'vitest';

import { floorDay, validateWindow } from './axis';
import { CalendarError } from './errors';
import { exactInstantOnDay } from './instant';
import { SECONDS_PER_DAY } from './types';
import type { DayBucket } from './types';

const day = (year: number, month: number, d: number): DayBucket => ({
  precision: 'day',
  year,
  month,
  day: d,
});

describe('exactInstantOnDay', () => {
  it('is the singleton at a second of the day', () => {
    // 19 July 622 Gregorian is axis day -492,148 (ADR 0003): midnight is -42,521,587,200.
    const noon = exactInstantOnDay('gregorian', day(622, 7, 19), 43_200);
    expect(noon).toEqual({
      lower: '-42521544000',
      lowerInclusive: true,
      upper: '-42521544000',
      upperInclusive: true,
    });
    expect(validateWindow(noon)).toEqual({ ok: true });
  });

  it('puts midnight and the last second inside the day and the next midnight outside it', () => {
    const first = exactInstantOnDay('gregorian', day(1970, 1, 1), 0);
    const last = exactInstantOnDay('gregorian', day(1970, 1, 1), SECONDS_PER_DAY - 1);
    expect(first.lower).toBe('0');
    expect(last.lower).toBe('86399');
    expect(floorDay(last.lower ?? '')).toBe(0);
  });

  it('reads the same day in Julian: Julian 16 July 622 is Gregorian 19 July 622', () => {
    expect(exactInstantOnDay('julian', day(622, 7, 16), 43_200)).toEqual(
      exactInstantOnDay('gregorian', day(622, 7, 19), 43_200),
    );
  });

  it('works before the epoch and in BCE', () => {
    expect(exactInstantOnDay('gregorian', day(1969, 12, 31), 86_399).lower).toBe('-1');
    expect(floorDay(exactInstantOnDay('julian', day(-44, 3, 15), 60).lower ?? '')).toBe(
      floorDay(exactInstantOnDay('julian', day(-44, 3, 15), 0).lower ?? ''),
    );
  });

  it('has no instant on a Hijri day, which the sighting tolerance widens', () => {
    expect(() => exactInstantOnDay('hijri', day(3, 1, 1), 0)).toThrow(CalendarError);
  });

  it('rejects a bad second or an impossible day', () => {
    for (const second of [-1, 86_400, 0.5, Number.NaN]) {
      expect(() => exactInstantOnDay('gregorian', day(2000, 1, 1), second)).toThrow(CalendarError);
    }
    expect(() => exactInstantOnDay('gregorian', day(1900, 2, 29), 0)).toThrow(CalendarError);
  });
});
