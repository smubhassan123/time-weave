import { describe, expect, it } from 'vitest';

import { getCalendar } from './calendars';
import { labelDateYears } from './labels';
import { readYear } from './year-window';

const hijri = getCalendar('hijri');

describe('readYear', () => {
  it('reads a year AH as its whole span, without the sighting tolerance', () => {
    const year = readYear('5 AH', 'ah');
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
    expect(readYear('625 CE', 'ah')?.label).toBe('625 CE');
    expect(readYear('625 ad', 'ah')?.label).toBe('625 CE');
    expect(readYear('44 BCE', 'ah')?.label).toBe('44 BCE');
    expect(readYear('44 b.c.', 'ah')?.label).toBe('44 BCE');
    const bce = readYear('1 BCE', 'ah');
    const ce = readYear('1 CE', 'ah');
    // 1 BCE is the year before 1 CE: the two spans meet.
    expect(bce?.window.upper).toBe(ce?.window.lower);
  });

  it('accepts the era before the number, no space, and dots', () => {
    const plain = readYear('5 AH', 'ah')?.window;
    expect(readYear('AH 5', 'ah')?.window).toEqual(plain);
    expect(readYear('5AH', 'ah')?.window).toEqual(plain);
    expect(readYear(' 5 A.H. ', 'ah')?.window).toEqual(plain);
  });

  it('reads a bare number in the era it is given, and says which', () => {
    expect(readYear('5', 'ah')?.window).toEqual(readYear('5 AH', 'ah')?.window);
    expect(readYear('625', 'ah')?.label).toBe('625 AH');
    expect(readYear('625', 'ce')?.window).toEqual(readYear('625 CE', 'ah')?.window);
    expect(readYear('625', 'ce')?.label).toBe('625 CE');
    // An era that is typed wins over the one a bare number gets.
    expect(readYear('625 AH', 'ce')?.label).toBe('625 AH');
    expect(readYear('AH 5', 'ce')?.label).toBe('5 AH');
  });

  it('follows the CE convention: Julian before 15 October 1582', () => {
    const before = readYear('1581 CE', 'ah');
    const switchYear = readYear('1582 CE', 'ah');
    expect(before?.window.upper).toBe(switchYear?.window.lower);
  });

  it('does not read a year that does not exist, or other words', () => {
    expect(readYear('0 CE', 'ah')).toBeNull();
    expect(readYear('0 AH', 'ah')).toBeNull();
    expect(readYear('10000 AH', 'ah')).toBeNull();
    expect(readYear('10001 BCE', 'ah')).toBeNull();
    expect(readYear('5 AM', 'ah')).toBeNull();
    expect(readYear('Badr', 'ah')).toBeNull();
    expect(readYear('5 AH 3', 'ah')).toBeNull();
    expect(readYear('', 'ah')).toBeNull();
  });
});
