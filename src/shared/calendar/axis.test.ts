import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  AXIS_POLICY_ID,
  ceilDay,
  compareAxisValues,
  dayToAxisValue,
  exactInstant,
  floorDay,
  isDayStart,
  startOfDay,
  validateWindow,
} from './axis';
import { CalendarError } from './errors';
import type { AxisWindow } from './types';

const window = (
  lower: string | null,
  lowerInclusive: boolean,
  upper: string | null,
  upperInclusive: boolean,
): AxisWindow => ({ lower, lowerInclusive, upper, upperInclusive });

describe('axis policy', () => {
  it('is named by ADR 0003', () => {
    expect(AXIS_POLICY_ID).toBe('civil-axis-v1');
  });
});

describe('validateWindow', () => {
  it('accepts every shape ADR 0003 allows', () => {
    const shapes: AxisWindow[] = [
      window('-42521587200', true, '-42521500800', false),
      window('0', false, '5', false),
      window('5', true, '5', true),
      window('1.5', true, '2', true),
      window('7', false, null, false),
      window(null, false, '7', true),
      window(null, false, null, false),
    ];
    for (const shape of shapes) {
      expect(validateWindow(shape)).toEqual({ ok: true });
    }
  });

  it.each([
    ['a null lower with an inclusive flag', window(null, true, '5', true)],
    ['a null upper with an inclusive flag', window('5', true, null, true)],
    ['lower after upper', window('6', true, '5', true)],
    ['equal bounds, exclusive lower', window('5', false, '5', true)],
    ['equal bounds, exclusive upper', window('5', true, '5', false)],
    ['a leading plus', window('+5', true, '9', true)],
    ['a trailing fractional zero', window('1.50', true, '9', true)],
    ['an exponent', window('1e3', true, '2000', true)],
    ['negative zero', window('-0', true, '1', true)],
    ['a number spelled Infinity', window('Infinity', true, null, false)],
  ])('rejects %s', (_name, input) => {
    expect(validateWindow(input).ok).toBe(false);
  });
});

describe('exactInstant', () => {
  it('is a singleton, both inclusive', () => {
    expect(exactInstant('-42521587200')).toEqual({
      lower: '-42521587200',
      lowerInclusive: true,
      upper: '-42521587200',
      upperInclusive: true,
    });
    expect(validateWindow(exactInstant('0.25'))).toEqual({ ok: true });
  });

  it('refuses a value that is not canonical', () => {
    expect(() => exactInstant('1.0')).toThrow(CalendarError);
    expect(() => exactInstant('')).toThrow(CalendarError);
  });
});

describe('axis values', () => {
  it('compares exact decimals, not floats', () => {
    expect(compareAxisValues('1', '2')).toBeLessThan(0);
    expect(compareAxisValues('-1', '-1')).toBe(0);
    expect(compareAxisValues('0.5', '0.25')).toBeGreaterThan(0);
    expect(compareAxisValues('9007199254740993', '9007199254740992')).toBeGreaterThan(0);
    expect(compareAxisValues('-0.5', '0')).toBeLessThan(0);
  });

  it('finds the day that holds a value, with floor and ceiling', () => {
    expect(floorDay('0')).toBe(0);
    expect(floorDay('86399')).toBe(0);
    expect(floorDay('86400')).toBe(1);
    expect(floorDay('-1')).toBe(-1);
    expect(floorDay('-86400')).toBe(-1);
    expect(floorDay('-86400.5')).toBe(-2);
    expect(floorDay('86399.5')).toBe(0);
    expect(ceilDay('0')).toBe(0);
    expect(ceilDay('1')).toBe(1);
    expect(ceilDay('86400')).toBe(1);
    expect(ceilDay('-1')).toBe(0);
    expect(ceilDay('-86400.5')).toBe(-1);
    expect(ceilDay('-86400')).toBe(-1);
  });

  it('knows midnight from any other instant', () => {
    expect(isDayStart('-42521587200')).toBe(true);
    expect(isDayStart('0')).toBe(true);
    expect(isDayStart('1')).toBe(false);
    expect(isDayStart('86400.5')).toBe(false);
    expect(isDayStart('-1')).toBe(false);
  });

  it('round-trips a day number through its axis value', () => {
    fc.assert(
      fc.property(fc.integer({ min: -5_000_000, max: 5_000_000 }), (day) => {
        const value = dayToAxisValue(day);
        expect(floorDay(value)).toBe(day);
        expect(ceilDay(value)).toBe(day);
        expect(isDayStart(value)).toBe(true);
      }),
    );
  });

  it('refuses values that are not canonical or are too far out', () => {
    expect(() => floorDay('1e3')).toThrow(CalendarError);
    expect(() => floorDay('9'.repeat(40))).toThrow(CalendarError);
  });
});

describe('startOfDay', () => {
  it('is midnight at the start of the day that holds the value, before 1970 too', () => {
    expect(startOfDay('0')).toBe('0');
    expect(startOfDay('86399.5')).toBe('0');
    expect(startOfDay('86400')).toBe('86400');
    expect(startOfDay('-1')).toBe('-86400');
    expect(startOfDay('-86400')).toBe('-86400');
  });
});
