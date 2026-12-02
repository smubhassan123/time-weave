import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compareDecimal, parseDecimal } from '@/shared/helpers';
import type { NumrangeBounds } from '@/shared/model';

import { formatNumrange, NumrangeError, parseNonEmptyNumrange, parseNumrange } from './numrange';

function bounds(
  lower: string | null,
  lowerInclusive: boolean,
  upper: string | null,
  upperInclusive: boolean,
): NumrangeBounds {
  return { lower, lowerInclusive, upper, upperInclusive };
}

describe('parseNumrange', () => {
  it.each([
    ['[1,5]', bounds('1', true, '5', true)],
    ['[1,5)', bounds('1', true, '5', false)],
    ['(1,5]', bounds('1', false, '5', true)],
    ['(1,5)', bounds('1', false, '5', false)],
  ])('reads every inclusivity combination: %s', (text, expected) => {
    expect(parseNumrange(text)).toEqual(expected);
    expect(formatNumrange(expected)).toBe(text);
  });

  it('reads a singleton', () => {
    expect(parseNumrange('[100,100]')).toEqual(bounds('100', true, '100', true));
    expect(parseNumrange('[-42521587200,-42521587200]')).toEqual(
      bounds('-42521587200', true, '-42521587200', true),
    );
  });

  it('reads unbounded sides as null with an exclusive flag', () => {
    expect(parseNumrange('(,)')).toEqual(bounds(null, false, null, false));
    expect(parseNumrange('(100,)')).toEqual(bounds('100', false, null, false));
    expect(parseNumrange('(,100]')).toEqual(bounds(null, false, '100', true));
    expect(parseNumrange('[0,)')).toEqual(bounds('0', true, null, false));
  });

  it('reads empty', () => {
    expect(parseNumrange('empty')).toEqual({ empty: true });
  });

  it('reads the day of 1 Muharram 1 AH exactly', () => {
    expect(parseNumrange('[-42521587200,-42521500800)')).toEqual(
      bounds('-42521587200', true, '-42521500800', false),
    );
  });

  it('keeps fractional and very long bounds exact and writes them canonically', () => {
    const range = parseNumrange('[1.50,123456789012345678901234567890.10)');
    expect(range).toEqual(bounds('1.5', true, '123456789012345678901234567890.1', false));
  });

  it('refuses text that PostgreSQL would never print for a valid range', () => {
    expect(() => parseNumrange('[5,5)')).toThrow(NumrangeError);
    expect(() => parseNumrange('(5,5]')).toThrow(NumrangeError);
    expect(() => parseNumrange('(5,5)')).toThrow(NumrangeError);
    expect(() => parseNumrange('[6,5]')).toThrow(NumrangeError);
    expect(() => parseNumrange('[,5]')).toThrow(NumrangeError);
    expect(() => parseNumrange('[1,]')).toThrow(NumrangeError);
    expect(() => parseNumrange('[,]')).toThrow(NumrangeError);
  });

  it.each(['NaN', 'Infinity', '-Infinity'])('rejects %s as a bound', (value) => {
    expect(() => parseNumrange(`[${value},5]`)).toThrow(NumrangeError);
    expect(() => parseNumrange(`[1,${value}]`)).toThrow(NumrangeError);
    expect(() => parseNumrange(`(${value},)`)).toThrow(/finite/);
  });

  it.each([
    '',
    'EMPTY',
    ' empty',
    'empty ',
    '[1,5',
    '1,5)',
    '[1 5)',
    '[1,2,3)',
    '[1, 5)',
    '[ 1,5)',
    '[1,5) ',
    '{1,5}',
    '[1e3,2e3)',
    '[a,b)',
    '[,',
    '[]',
    '()',
    ',',
  ])('does not repair malformed text %j', (text) => {
    expect(() => parseNumrange(text)).toThrow(NumrangeError);
  });
});

describe('parseNonEmptyNumrange', () => {
  it('returns the bound object', () => {
    expect(parseNonEmptyNumrange('[1,2)')).toEqual(bounds('1', true, '2', false));
  });

  it('refuses empty', () => {
    expect(() => parseNonEmptyNumrange('empty')).toThrow(NumrangeError);
  });
});

describe('formatNumrange', () => {
  it('writes the grammar with no spaces', () => {
    expect(formatNumrange(bounds('100', true, '100', true))).toBe('[100,100]');
    expect(formatNumrange(bounds('100', false, null, false))).toBe('(100,)');
    expect(formatNumrange(bounds('0', true, '86400', false))).toBe('[0,86400)');
    expect(formatNumrange(bounds(null, false, null, false))).toBe('(,)');
    expect(formatNumrange(bounds(null, false, '7', true))).toBe('(,7]');
    expect(formatNumrange({ empty: true })).toBe('empty');
  });

  it('writes bounds in canonical form', () => {
    expect(formatNumrange(bounds('1.50', true, '2.00', false))).toBe('[1.5,2)');
    expect(formatNumrange(bounds('-0.0', true, '0', true))).toBe('[0,0]');
  });

  it('refuses a singleton unless both sides are inclusive', () => {
    expect(() => formatNumrange(bounds('5', true, '5', false))).toThrow(NumrangeError);
    expect(() => formatNumrange(bounds('5', false, '5', true))).toThrow(NumrangeError);
    expect(() => formatNumrange(bounds('5', false, '5', false))).toThrow(NumrangeError);
    expect(() => formatNumrange(bounds('5.0', false, '5', false))).toThrow(NumrangeError);
  });

  it('refuses a lower bound above the upper bound, compared exactly', () => {
    expect(() => formatNumrange(bounds('6', true, '5', true))).toThrow(NumrangeError);
    expect(() =>
      formatNumrange(bounds('9007199254740993', true, '9007199254740992', true)),
    ).toThrow(NumrangeError);
  });

  it('refuses an inclusive unbounded side', () => {
    expect(() => formatNumrange(bounds(null, true, '5', true))).toThrow(NumrangeError);
    expect(() => formatNumrange(bounds('5', true, null, true))).toThrow(NumrangeError);
    expect(() => formatNumrange(bounds(null, true, null, true))).toThrow(NumrangeError);
  });

  it.each(['NaN', 'Infinity', '-Infinity', '1e3', '+1', ' 1', ''])(
    'refuses the bound %j',
    (value) => {
      expect(() => formatNumrange(bounds(value, true, '9', true))).toThrow(NumrangeError);
      expect(() => formatNumrange(bounds('0', true, value, true))).toThrow(NumrangeError);
    },
  );
});

const decimal = fc
  .tuple(fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }), fc.integer({ min: 0, max: 12 }))
  .map(([unscaled, scale]) => {
    const digits = (unscaled < 0n ? -unscaled : unscaled).toString().padStart(scale + 1, '0');
    const whole = digits.slice(0, digits.length - scale);
    const fraction = digits.slice(digits.length - scale).replace(/0+$/, '');
    return `${unscaled < 0n && (whole !== '0' || fraction !== '') ? '-' : ''}${whole}${fraction === '' ? '' : `.${fraction}`}`;
  });

function ordered(a: string, b: string): [string, string] {
  return compareDecimal(parseDecimal(a), parseDecimal(b)) <= 0 ? [a, b] : [b, a];
}

const validRange: fc.Arbitrary<NumrangeBounds> = fc.oneof(
  // both sides present
  fc
    .tuple(decimal, decimal, fc.boolean(), fc.boolean())
    .map(([x, y, lowerInclusive, upperInclusive]) => {
      const [lower, upper] = ordered(x, y);
      return lower === upper
        ? bounds(lower, true, upper, true)
        : bounds(lower, lowerInclusive, upper, upperInclusive);
    }),
  // only the lower side
  fc
    .tuple(decimal, fc.boolean())
    .map(([lower, inclusive]) => bounds(lower, inclusive, null, false)),
  // only the upper side
  fc
    .tuple(decimal, fc.boolean())
    .map(([upper, inclusive]) => bounds(null, false, upper, inclusive)),
  // neither
  fc.constant(bounds(null, false, null, false)),
);

describe('numrange round trips', () => {
  it('parseNumrange(formatNumrange(r)) is r for every valid range', () => {
    fc.assert(
      fc.property(validRange, (range) => {
        expect(parseNumrange(formatNumrange(range))).toEqual(range);
      }),
    );
  });

  it('formatNumrange(parseNumrange(t)) is t for every text it writes', () => {
    fc.assert(
      fc.property(validRange, (range) => {
        const text = formatNumrange(range);
        expect(formatNumrange(parseNumrange(text))).toBe(text);
      }),
    );
  });

  it('covers every inclusivity combination of a span, and a singleton', () => {
    for (const lowerInclusive of [true, false]) {
      for (const upperInclusive of [true, false]) {
        const span = bounds('-10', lowerInclusive, '10', upperInclusive);
        expect(parseNumrange(formatNumrange(span))).toEqual(span);
      }
    }
    const singleton = bounds('7', true, '7', true);
    expect(parseNumrange(formatNumrange(singleton))).toEqual(singleton);
  });
});
