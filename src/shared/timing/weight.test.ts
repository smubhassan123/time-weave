import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { formatDecimal } from '@/shared/helpers';

import { parseRational } from './rational';
import {
  addWeight,
  compareWeight,
  isNegativeWeight,
  negateWeight,
  weight,
  ZERO_WEIGHT,
} from './weight';
import type { Weight } from './weight';

const w = (value: string, strict: boolean): Weight => weight(parseRational(value), strict);

const arbWeight = fc
  .tuple(
    fc.bigInt({ min: -(10n ** 20n), max: 10n ** 20n }),
    fc.integer({ min: 0, max: 6 }),
    fc.bigInt({ min: 0n, max: 5n }),
  )
  .map(([unscaled, scale, strict]) => ({
    value: parseRational(formatDecimal({ unscaled, scale })),
    strict,
  }));

describe('weight', () => {
  it('counts one strict step for a strict bound and none for a closed one', () => {
    expect(w('5', true).strict).toBe(1n);
    expect(w('5', false).strict).toBe(0n);
    expect(w('5', false).value).toEqual(parseRational('5'));
  });
});

describe('negateWeight', () => {
  it('cancels with the weight, and reverses the order', () => {
    fc.assert(
      fc.property(arbWeight, arbWeight, (a, b) => {
        expect(addWeight(a, negateWeight(a))).toEqual(ZERO_WEIGHT);
        expect(compareWeight(negateWeight(a), negateWeight(b))).toBe(compareWeight(b, a));
      }),
    );
  });
});

describe('addWeight', () => {
  it('adds values and strict counts', () => {
    expect(addWeight(w('1.5', true), w('-0.25', true))).toEqual({
      value: parseRational('1.25'),
      strict: 2n,
    });
  });

  it('is commutative and associative with a zero weight', () => {
    fc.assert(
      fc.property(arbWeight, arbWeight, arbWeight, (a, b, c) => {
        expect(addWeight(a, b)).toEqual(addWeight(b, a));
        expect(addWeight(addWeight(a, b), c)).toEqual(addWeight(a, addWeight(b, c)));
        expect(addWeight(a, ZERO_WEIGHT)).toEqual(a);
      }),
    );
  });
});

describe('compareWeight', () => {
  it('compares by value first', () => {
    expect(compareWeight(w('1', false), w('2', false))).toBe(-1);
    expect(compareWeight(w('2', true), w('1', false))).toBe(1);
  });

  it('puts more strict steps below on equal values', () => {
    expect(compareWeight(w('3', true), w('3', false))).toBe(-1);
    expect(compareWeight(w('3', false), w('3', true))).toBe(1);
    expect(compareWeight(w('3', true), w('3', true))).toBe(0);
  });

  it('is reflexive, antisymmetric, transitive, and total', () => {
    fc.assert(
      fc.property(arbWeight, arbWeight, arbWeight, (a, b, c) => {
        expect(compareWeight(a, a)).toBe(0);
        // A sum, not a negation: -0 is not 0 to `toBe`, and equal weights compare as 0 both ways.
        expect(compareWeight(a, b) + compareWeight(b, a)).toBe(0);
        if (compareWeight(a, b) <= 0 && compareWeight(b, c) <= 0) {
          expect(compareWeight(a, c)).toBeLessThanOrEqual(0);
        }
      }),
    );
  });

  it('is zero exactly for equal weights', () => {
    fc.assert(
      fc.property(arbWeight, arbWeight, (a, b) => {
        expect(compareWeight(a, b) === 0).toBe(
          a.strict === b.strict && a.value.num === b.value.num && a.value.den === b.value.den,
        );
      }),
    );
  });

  it('is monotone under addition', () => {
    fc.assert(
      fc.property(arbWeight, arbWeight, arbWeight, (a, b, c) => {
        expect(compareWeight(addWeight(a, c), addWeight(b, c))).toBe(compareWeight(a, b));
      }),
    );
  });
});

describe('isNegativeWeight (plan §5.10)', () => {
  it('treats a zero-sum cycle with a strict edge as negative', () => {
    // A < B gives B - A > 0, so the edge B -> A has weight (0, 1); B - A <= 0 gives A -> B (0, 0).
    expect(isNegativeWeight(addWeight(w('0', true), w('0', false)))).toBe(true);
  });

  it('does not treat a zero-sum cycle of closed edges as negative', () => {
    expect(isNegativeWeight(addWeight(w('3', false), w('-3', false)))).toBe(false);
  });

  it('treats a strict cycle that sums to a nonzero value by its value alone', () => {
    expect(isNegativeWeight(addWeight(w('2', true), w('-1', false)))).toBe(false);
    expect(isNegativeWeight(addWeight(w('1', true), w('-2', false)))).toBe(true);
  });

  it('compounds strict edges', () => {
    const twice = addWeight(w('0', true), w('0', true));
    expect(twice.strict).toBe(2n);
    expect(compareWeight(twice, w('0', true))).toBe(-1);
    expect(isNegativeWeight(twice)).toBe(true);
  });

  it('lets a positive value beat any strict count', () => {
    const many = Array.from({ length: 50 }, () => w('0', true)).reduce(addWeight, ZERO_WEIGHT);
    expect(many.strict).toBe(50n);
    const tiny = w('0.000000000000000000000000001', false);
    expect(compareWeight(tiny, many)).toBe(1);
    expect(isNegativeWeight(addWeight(many, w('0.000000000000000000000000001', false)))).toBe(
      false,
    );
  });

  it('is false for the zero weight', () => {
    expect(isNegativeWeight(ZERO_WEIGHT)).toBe(false);
  });
});
