import { describe, expect, it } from 'vitest';

import { getCalendar } from './calendars';
import { labelDateYears } from './labels';
import { readYear, readYearRange } from './year-window';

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

describe('readYearRange', () => {
  const span = (text: string, bareEra: 'ah' | 'ce' = 'ah') => {
    const year = readYear(text, bareEra);
    if (year === null) {
      throw new Error(`${text} is not a year`);
    }
    return year;
  };

  it('reads each side with readYear, in either calendar, and a bare number in the era it is given', () => {
    const range = readYearRange('1 AH', '632 CE', 'ah');
    expect(range).toMatchObject({ ok: true, since: span('1 AH'), until: span('632 CE') });
    const bare = readYearRange('5', '10', 'ce');
    expect(bare).toMatchObject({ ok: true, since: span('5 CE'), until: span('10 CE') });
    expect(readYearRange('5', undefined, 'ah')).toMatchObject({ ok: true, since: span('5 AH') });
  });

  it('counts both years in full: from the first moment of since to the last moment of until', () => {
    const range = readYearRange('1 AH', '10 AH', 'ah');
    expect(range.ok && range.extent).toEqual({
      lower: span('1 AH').window.lower,
      lowerInclusive: true,
      upper: span('10 AH').window.upper,
      upperInclusive: false,
    });
    // The last moment of 10 AH is the moment before 11 AH begins: nothing of 10 AH is left out, and none of 11 AH is in.
    expect(span('10 AH').window.upper).toBe(span('11 AH').window.lower);
    // "Before 5 AH" is until 4 AH.
    const before = readYearRange(undefined, '4 AH', 'ah');
    expect(before.ok && before.extent.upper).toBe(span('5 AH').window.lower);
  });

  it('leaves a side open when it is not given: since alone, until alone, and neither', () => {
    const since = readYearRange('11 AH', undefined, 'ah');
    expect(since).toMatchObject({ ok: true, until: null });
    expect(since.ok && since.extent).toEqual({
      lower: span('11 AH').window.lower,
      lowerInclusive: true,
      upper: null,
      upperInclusive: false,
    });
    const until = readYearRange(undefined, '610 CE', 'ah');
    expect(until).toMatchObject({ ok: true, since: null });
    expect(until.ok && until.extent).toEqual({
      lower: null,
      lowerInclusive: false,
      upper: span('610 CE').window.upper,
      upperInclusive: false,
    });
    expect(readYearRange(undefined, undefined, 'ah')).toMatchObject({
      ok: true,
      since: null,
      until: null,
    });
  });

  it('names the side that is not a year, and both when both are not', () => {
    expect(readYearRange('soon', '10 AH', 'ah')).toEqual({
      ok: false,
      problems: { since: true, until: false, order: false },
    });
    expect(readYearRange('1 AH', 'later', 'ah')).toEqual({
      ok: false,
      problems: { since: false, until: true, order: false },
    });
    expect(readYearRange('soon', 'later', 'ah')).toEqual({
      ok: false,
      problems: { since: true, until: true, order: false },
    });
    // Words that are blank or a year that does not exist are not years either.
    expect(readYearRange('', undefined, 'ah').ok).toBe(false);
    expect(readYearRange('0 AH', undefined, 'ah').ok).toBe(false);
  });

  it('refuses a since after the until, across calendars too, and takes the same year twice', () => {
    const order = { ok: false, problems: { since: false, until: false, order: true } };
    expect(readYearRange('10 AH', '1 AH', 'ah')).toEqual(order);
    expect(readYearRange('700 CE', '10 AH', 'ah')).toEqual(order);
    expect(readYearRange('1 CE', '44 BCE', 'ah')).toEqual(order);
    expect(readYearRange('5 AH', '5 AH', 'ah').ok).toBe(true);
    expect(readYearRange('1 AH', '700 CE', 'ah').ok).toBe(true);
  });
});
