import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compareDecimal, parseDecimal } from '@/shared/helpers';

import {
  boundKind,
  boundKindSchema,
  decimalStringSchema,
  emptyNumrangeSchema,
  numrangeBoundsSchema,
  numrangeSchema,
} from './bounds';
import type { BoundKind, NumrangeBounds } from './bounds';

function bounds(
  lower: string | null,
  lowerInclusive: boolean,
  upper: string | null,
  upperInclusive: boolean,
): NumrangeBounds {
  return { lower, lowerInclusive, upper, upperInclusive };
}

describe('decimalStringSchema', () => {
  it.each(['0', '-1', '0.5', '-42521587200', '100', '12345678901234567890.000001'])(
    'accepts the canonical form %s',
    (text) => {
      expect(decimalStringSchema.safeParse(text).success).toBe(true);
    },
  );

  it.each(['1.50', '007', '1e3', '+4', 'NaN', 'Infinity', '-Infinity', '-0', '', ' 1', '1 ', '.5'])(
    'rejects %j',
    (text) => {
      expect(decimalStringSchema.safeParse(text).success).toBe(false);
    },
  );

  it('rejects a JSON number', () => {
    expect(decimalStringSchema.safeParse(5).success).toBe(false);
  });
});

describe('numrangeBoundsSchema', () => {
  it('accepts every inclusivity combination, a singleton, and unbounded sides', () => {
    for (const [lowerInclusive, upperInclusive] of [
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      expect(
        numrangeBoundsSchema.safeParse(bounds('1', lowerInclusive, '5', upperInclusive)).success,
      ).toBe(true);
    }
    expect(numrangeBoundsSchema.safeParse(bounds('5', true, '5', true)).success).toBe(true);
    expect(numrangeBoundsSchema.safeParse(bounds(null, false, null, false)).success).toBe(true);
    expect(numrangeBoundsSchema.safeParse(bounds('1', true, null, false)).success).toBe(true);
    expect(numrangeBoundsSchema.safeParse(bounds(null, false, '1', true)).success).toBe(true);
  });

  it('rejects an inclusive unbounded side', () => {
    expect(numrangeBoundsSchema.safeParse(bounds(null, true, '5', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('5', true, null, true)).success).toBe(false);
  });

  it('rejects lower above upper, including by value rather than by text', () => {
    expect(numrangeBoundsSchema.safeParse(bounds('6', true, '5', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('10', true, '9', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('-5', true, '-6', true)).success).toBe(false);
  });

  it('rejects equal bounds unless both sides are inclusive (they would be empty)', () => {
    expect(numrangeBoundsSchema.safeParse(bounds('5', true, '5', false)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('5', false, '5', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('5', false, '5', false)).success).toBe(false);
  });

  it('rejects non-canonical and non-finite bounds', () => {
    expect(numrangeBoundsSchema.safeParse(bounds('1.0', true, '5', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('NaN', true, '5', true)).success).toBe(false);
    expect(numrangeBoundsSchema.safeParse(bounds('1', true, 'Infinity', true)).success).toBe(false);
  });

  it('rejects a missing flag, a number bound, and extra keys', () => {
    expect(numrangeBoundsSchema.safeParse({ lower: '1', upper: '2' }).success).toBe(false);
    expect(
      numrangeBoundsSchema.safeParse({ ...bounds(null, false, null, false), lower: 1 }).success,
    ).toBe(false);
    expect(
      numrangeBoundsSchema.safeParse({ ...bounds('1', true, '2', true), displayDate: 'x' }).success,
    ).toBe(false);
  });
});

describe('empty range', () => {
  it('is its own value, valid only where numrangeSchema is used', () => {
    expect(emptyNumrangeSchema.safeParse({ empty: true }).success).toBe(true);
    expect(numrangeSchema.safeParse({ empty: true }).success).toBe(true);
    expect(numrangeSchema.safeParse(bounds('1', true, '2', false)).success).toBe(true);
    expect(numrangeBoundsSchema.safeParse({ empty: true }).success).toBe(false);
    expect(emptyNumrangeSchema.safeParse({ empty: false }).success).toBe(false);
  });
});

describe('boundKind', () => {
  it.each<[NumrangeBounds, BoundKind]>([
    [bounds(null, false, null, false), 'unbounded'],
    [bounds('1', true, null, false), 'lower_only'],
    [bounds('1', false, null, false), 'lower_only'],
    [bounds(null, false, '1', true), 'upper_only'],
    [bounds(null, false, '1', false), 'upper_only'],
    [bounds('5', true, '5', true), 'exact'],
    [bounds('1', true, '5', true), 'bounded'],
    [bounds('1', true, '5', false), 'bounded'],
    [bounds('1', false, '5', false), 'bounded'],
  ])('classifies %j as %s', (window, expected) => {
    expect(boundKind(window)).toBe(expected);
  });

  it('is always one of the five kinds and agrees with the shape of the window', () => {
    const decimal = fc
      .tuple(fc.bigInt({ min: -(10n ** 12n), max: 10n ** 12n }), fc.integer({ min: 0, max: 3 }))
      .map(([digits, scale]) => {
        const text = digits.toString();
        const negative = text.startsWith('-');
        const body = (negative ? text.slice(1) : text).padStart(scale + 1, '0');
        const whole = body.slice(0, body.length - scale);
        const fraction = body.slice(body.length - scale);
        return `${negative ? '-' : ''}${whole}${scale > 0 ? `.${fraction}` : ''}`;
      })
      .filter((text) => decimalStringSchema.safeParse(text).success);
    const window = fc
      .tuple(
        fc.option(decimal, { nil: null }),
        fc.option(decimal, { nil: null }),
        fc.boolean(),
        fc.boolean(),
      )
      .map(([a, b, lowerInclusive, upperInclusive]) => {
        const [lower, upper] =
          a !== null && b !== null && compareDecimal(parseDecimal(a), parseDecimal(b)) > 0
            ? [b, a]
            : [a, b];
        return bounds(
          lower,
          lower !== null && lowerInclusive,
          upper,
          upper !== null && upperInclusive,
        );
      })
      .filter((candidate) => numrangeBoundsSchema.safeParse(candidate).success);

    fc.assert(
      fc.property(window, (candidate) => {
        const kind = boundKind(candidate);
        expect(boundKindSchema.safeParse(kind).success).toBe(true);
        expect(kind === 'unbounded').toBe(candidate.lower === null && candidate.upper === null);
        expect(kind === 'lower_only').toBe(candidate.lower !== null && candidate.upper === null);
        expect(kind === 'upper_only').toBe(candidate.lower === null && candidate.upper !== null);
        const bothPresent = candidate.lower !== null && candidate.upper !== null;
        expect(kind === 'exact' || kind === 'bounded').toBe(bothPresent);
        if (kind === 'exact') {
          expect(candidate.lower).toBe(candidate.upper);
          expect(candidate.lowerInclusive && candidate.upperInclusive).toBe(true);
        }
      }),
    );
  });
});
