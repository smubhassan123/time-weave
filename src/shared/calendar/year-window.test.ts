import { describe, expect, it } from 'vitest';

import { getCalendar } from './calendars';
import { labelDateYears } from './labels';
import { readYear } from './year-window';

const hijri = getCalendar('hijri');

describe('readYear', () => {
  it('reads a year AH as its whole span, without the sighting tolerance', () => {
    const year = readYear('5 AH');
    expect(year?.label).toBe('5 AH');
    // The calendar's own window for the year is two days wider at each end (the sighting).
    const widened = hijri.toAxis({ precision: 'year', year: 5 });
    const twoDays = 2 * 86_400;
    expect(year?.window).toMatchObject({ lowerInclusive: true, upperInclusive: false });
    expect(Number(year?.window.lower) - Number(widened.lower)).toBe(twoDays);
    expect(Number(widened.upper) - Number(year?.window.upper)).toBe(twoDays);
    expect(labelDateYears(year?.window ?? widened)).toEqual({ ah: '5 AH', ce: '626–627 CE' });
  });

  it('reads CE and AD years, and BCE and BC years as astronomical years', () => {
    expect(readYear('625 CE')?.label).toBe('625 CE');
    expect(readYear('625 ad')?.label).toBe('625 CE');
    expect(readYear('44 BCE')?.label).toBe('44 BCE');
    expect(readYear('44 b.c.')?.label).toBe('44 BCE');
    const bce = readYear('1 BCE');
    const ce = readYear('1 CE');
    // 1 BCE is the year before 1 CE: the two spans meet.
    expect(bce?.window.upper).toBe(ce?.window.lower);
  });

  it('accepts the era before the number, no space, and dots', () => {
    const plain = readYear('5 AH')?.window;
    expect(readYear('AH 5')?.window).toEqual(plain);
    expect(readYear('5AH')?.window).toEqual(plain);
    expect(readYear(' 5 A.H. ')?.window).toEqual(plain);
  });

  it('reads a bare number as a year AH, the first calendar of the app', () => {
    expect(readYear('5')?.window).toEqual(readYear('5 AH')?.window);
    expect(readYear('625')?.label).toBe('625 AH');
  });

  it('follows the CE convention: Julian before 15 October 1582', () => {
    const before = readYear('1581 CE');
    const switchYear = readYear('1582 CE');
    expect(before?.window.upper).toBe(switchYear?.window.lower);
  });

  it('does not read a year that does not exist, or other words', () => {
    expect(readYear('0 CE')).toBeNull();
    expect(readYear('0 AH')).toBeNull();
    expect(readYear('10000 AH')).toBeNull();
    expect(readYear('10001 BCE')).toBeNull();
    expect(readYear('5 AM')).toBeNull();
    expect(readYear('Badr')).toBeNull();
    expect(readYear('5 AH 3')).toBeNull();
    expect(readYear('')).toBeNull();
  });
});
