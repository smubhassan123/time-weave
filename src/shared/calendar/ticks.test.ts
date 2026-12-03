import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compareAxisValues, dayToAxisValue } from './axis';
import { getCalendar } from './calendars';
import { CalendarError } from './errors';
import { hijriToDay } from './hijri';
import { axisTicks, hijriTicks } from './ticks';
import type { Bucket, CalendarId } from './types';

function start(id: CalendarId, bucket: Bucket): string {
  return getCalendar(id).toAxis(bucket).lower ?? '0';
}

const year = (y: number): Bucket => ({ precision: 'year', year: y });
const labels = (ticks: readonly { label: string }[]): string[] => ticks.map((tick) => tick.label);

describe('axisTicks', () => {
  it('picks centuries for a millennium, at CE bucket starts (Julian, then Gregorian)', () => {
    const ticks = axisTicks(start('gregorian', year(1000)), start('gregorian', year(2000)), 12);
    // 1 January 1000 is Julian (the first tick), and 1 January 1600 is Gregorian.
    expect(labels(ticks)).toEqual([
      '1000 CE',
      '1100 CE',
      '1200 CE',
      '1300 CE',
      '1400 CE',
      '1500 CE',
      '1600 CE',
      '1700 CE',
      '1800 CE',
      '1900 CE',
      '2000 CE',
    ]);
    expect(ticks[5]?.value).toBe(start('julian', year(1500)));
    expect(ticks[6]?.value).toBe(start('gregorian', year(1600)));
  });

  it('chooses finer steps when there is room', () => {
    const ticks = axisTicks(start('julian', year(1000)), start('julian', year(1100)), 12);
    expect(labels(ticks)).toEqual([
      '1000 CE',
      '1010 CE',
      '1020 CE',
      '1030 CE',
      '1040 CE',
      '1050 CE',
      '1060 CE',
      '1070 CE',
      '1080 CE',
      '1090 CE',
      '1100 CE',
    ]);
  });

  it('counts BCE years by their label, with no year 0', () => {
    const ticks = axisTicks(start('julian', year(-499)), start('julian', year(100)), 8);
    expect(labels(ticks)).toEqual([
      '500 BCE',
      '400 BCE',
      '300 BCE',
      '200 BCE',
      '100 BCE',
      '100 CE',
    ]);
    expect(ticks[4]?.value).toBe(start('julian', year(-99)));
  });

  it('uses months, then days, as the range shrinks', () => {
    const months = axisTicks(start('gregorian', year(1700)), start('gregorian', year(1701)), 12);
    expect(labels(months)).toEqual([
      'January 1700 CE',
      'April 1700 CE',
      'July 1700 CE',
      'October 1700 CE',
      'January 1701 CE',
    ]);

    const march = (day: number): string =>
      start('julian', { precision: 'day', year: 1250, month: 3, day });
    expect(labels(axisTicks(march(1), march(11), 5))).toEqual([
      '1 March 1250 CE',
      '6 March 1250 CE',
      '11 March 1250 CE',
    ]);
    expect(axisTicks(march(1), march(11), 20)).toHaveLength(11);
  });

  it('keeps every tick on the first instant of a bucket, as an exact integer string', () => {
    const ticks = axisTicks(
      start('julian', { precision: 'month', year: 1582, month: 9 }),
      start('gregorian', { precision: 'month', year: 1583, month: 2 }),
      8,
    );
    for (const tick of ticks) {
      expect(tick.value).toMatch(/^-?[1-9][0-9]*$/);
      expect(BigInt(tick.value) % 86_400n).toBe(0n);
    }
    expect(labels(ticks)).toContain('October 1582 CE');
    expect(labels(ticks)).toContain('November 1582 CE');
  });

  it('reads fractional range ends exactly', () => {
    // Half a second after midnight on 1 January 1250 (the axis value is negative).
    const midnight = BigInt(start('julian', year(1250)));
    const justAfter = `-${String(-midnight - 1n)}.5`;
    const ticks = axisTicks(justAfter, start('julian', year(1252)), 5);
    // January 1250 starts before the range, so the first tick is July.
    expect(labels(ticks)).toEqual([
      'July 1250 CE',
      'January 1251 CE',
      'July 1251 CE',
      'January 1252 CE',
    ]);
  });

  it('returns nothing when even the coarsest step has too many ticks, or none fit', () => {
    expect(axisTicks(dayToAxisValue(-4_000_000), dayToAxisValue(2_900_000), 5)).toEqual([]);
    expect(axisTicks('1', '2', 5)).toEqual([]);
    expect(axisTicks('0', '86400', 0)).toEqual([]);
    expect(axisTicks('0', '86400', 1.5)).toEqual([]);
    expect(axisTicks('0', '86400', Number.NaN)).toEqual([]);
  });

  it('refuses a range that ends before it starts, or a value that is not canonical', () => {
    expect(() => axisTicks('10', '5', 5)).toThrow(CalendarError);
    expect(() => axisTicks('1.0', '5', 5)).toThrow(CalendarError);
  });

  it('gives ascending ticks inside the range, never more than asked for', () => {
    const days = fc.integer({ min: -2_000_000, max: 2_000_000 });
    fc.assert(
      fc.property(
        days,
        fc.integer({ min: 0, max: 800_000 }),
        fc.integer({ min: 1, max: 30 }),
        (from, span, max) => {
          const a = dayToAxisValue(from);
          const b = dayToAxisValue(from + span);
          const ticks = axisTicks(a, b, max);
          expect(ticks.length).toBeLessThanOrEqual(max);
          for (const [index, tick] of ticks.entries()) {
            expect(compareAxisValues(tick.value, a)).toBeGreaterThanOrEqual(0);
            expect(compareAxisValues(tick.value, b)).toBeLessThanOrEqual(0);
            const previous = ticks[index - 1];
            if (previous !== undefined) {
              expect(compareAxisValues(previous.value, tick.value)).toBeLessThan(0);
            }
          }
        },
      ),
    );
  });
});

describe('hijriTicks', () => {
  const hijriYear = (y: number): string => dayToAxisValue(hijriToDay(y, 1, 1));

  it('picks years for a stretch of decades, on the first day of each Hijri year', () => {
    const ticks = hijriTicks(hijriYear(1), hijriYear(41), 10);
    expect(labels(ticks)).toEqual([
      '5 AH',
      '10 AH',
      '15 AH',
      '20 AH',
      '25 AH',
      '30 AH',
      '35 AH',
      '40 AH',
    ]);
    expect(ticks[0]?.value).toBe(dayToAxisValue(hijriToDay(5, 1, 1)));
  });

  it('picks months when there is room, in the Hijri calendar’s own words', () => {
    const ticks = hijriTicks(hijriYear(1), hijriYear(2), 30);
    expect(ticks).toHaveLength(13);
    expect(labels(ticks).slice(0, 3)).toEqual(['Muḥarram 1 AH', 'Ṣafar 1 AH', 'Rabīʿ I 1 AH']);
    expect(labels(ticks).at(-1)).toBe('Muḥarram 2 AH');
    expect(ticks[2]?.value).toBe(dayToAxisValue(hijriToDay(1, 3, 1)));
  });

  it('has no ticks before 1 AH and starts at the first month when the range reaches back', () => {
    expect(hijriTicks('0', '86400', 10)).toEqual([]);
    expect(hijriTicks('-50000000000', '-42600000000', 10)).toEqual([]);
    const ticks = hijriTicks('-50000000000', hijriYear(2), 30);
    expect(labels(ticks)[0]).toBe('Muḥarram 1 AH');
  });

  it('gives up with no ticks when even the coarsest step has too many, and rejects a reversed range', () => {
    expect(hijriTicks(hijriYear(1), hijriYear(2000), 1)).toEqual([]);
    expect(hijriTicks(hijriYear(1), hijriYear(2), 0)).toEqual([]);
    expect(() => hijriTicks('5', '1', 10)).toThrow(CalendarError);
  });

  it('never gives more ticks than asked, in order, whatever the range', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1500 }),
        fc.integer({ min: 0, max: 400 }),
        fc.integer({ min: 1, max: 40 }),
        (from, length, limit) => {
          const ticks = hijriTicks(hijriYear(from), hijriYear(from + length), limit);
          expect(ticks.length).toBeLessThanOrEqual(limit);
          ticks.slice(1).forEach((tick, i) => {
            expect(compareAxisValues(ticks[i]?.value ?? '0', tick.value)).toBeLessThan(0);
          });
        },
      ),
    );
  });
});
