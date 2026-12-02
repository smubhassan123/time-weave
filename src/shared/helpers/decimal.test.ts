import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  canonicalizeDecimal,
  compareDecimal,
  DecimalError,
  formatDecimal,
  parseDecimal,
} from './decimal';

describe('parseDecimal', () => {
  it('reads canonical text as unscaled digits and a scale', () => {
    expect(parseDecimal('0')).toEqual({ unscaled: 0n, scale: 0 });
    expect(parseDecimal('-1')).toEqual({ unscaled: -1n, scale: 0 });
    expect(parseDecimal('0.5')).toEqual({ unscaled: 5n, scale: 1 });
    expect(parseDecimal('-42521587200')).toEqual({ unscaled: -42521587200n, scale: 0 });
    expect(parseDecimal('100')).toEqual({ unscaled: 100n, scale: 0 });
  });

  it('accepts what PostgreSQL prints and returns the normalized value', () => {
    expect(parseDecimal('1.50')).toEqual({ unscaled: 15n, scale: 1 });
    expect(parseDecimal('-0.0')).toEqual({ unscaled: 0n, scale: 0 });
    expect(parseDecimal('-0')).toEqual({ unscaled: 0n, scale: 0 });
    expect(parseDecimal('2.000')).toEqual({ unscaled: 2n, scale: 0 });
    expect(parseDecimal('0.0010')).toEqual({ unscaled: 1n, scale: 3 });
  });

  it.each(['NaN', 'Infinity', '-Infinity'])('rejects %s', (text) => {
    expect(() => parseDecimal(text)).toThrow(DecimalError);
    expect(() => parseDecimal(text)).toThrow(/not a finite decimal/);
  });

  it.each([
    '',
    ' ',
    ' 1',
    '1 ',
    '+4',
    '1e3',
    '1E3',
    '007',
    '00',
    '-007',
    '.5',
    '5.',
    '1.2.3',
    '--1',
    '0x10',
    '1,5',
    '1_000',
    'nan',
    'infinity',
    '١',
  ])('rejects %j', (text) => {
    expect(() => parseDecimal(text)).toThrow(DecimalError);
  });

  it('keeps values far beyond 2^53 exact', () => {
    const big = '123456789012345678901234567890.000000000000000000001';
    expect(formatDecimal(parseDecimal(big))).toBe(big);
    expect(parseDecimal(big).unscaled).toBe(123456789012345678901234567890000000000000000000001n);
    const huge = '-9007199254740993';
    expect(Number(huge).toString()).not.toBe(huge);
    expect(formatDecimal(parseDecimal(huge))).toBe(huge);
  });
});

describe('formatDecimal', () => {
  it('writes the canonical form', () => {
    expect(formatDecimal({ unscaled: 0n, scale: 0 })).toBe('0');
    expect(formatDecimal({ unscaled: 5n, scale: 1 })).toBe('0.5');
    expect(formatDecimal({ unscaled: -5n, scale: 3 })).toBe('-0.005');
    expect(formatDecimal({ unscaled: 1234n, scale: 2 })).toBe('12.34');
    expect(formatDecimal({ unscaled: -42521587200n, scale: 0 })).toBe('-42521587200');
  });

  it('drops trailing fractional zeros and the sign of zero', () => {
    expect(formatDecimal({ unscaled: 1500n, scale: 3 })).toBe('1.5');
    expect(formatDecimal({ unscaled: 100n, scale: 2 })).toBe('1');
    expect(formatDecimal({ unscaled: 0n, scale: 4 })).toBe('0');
  });

  it('rejects a scale that is negative, fractional, or not a number', () => {
    expect(() => formatDecimal({ unscaled: 1n, scale: -1 })).toThrow(DecimalError);
    expect(() => formatDecimal({ unscaled: 1n, scale: 0.5 })).toThrow(DecimalError);
    expect(() => formatDecimal({ unscaled: 1n, scale: Number.NaN })).toThrow(DecimalError);
    expect(() => formatDecimal({ unscaled: 1n, scale: Number.POSITIVE_INFINITY })).toThrow(
      DecimalError,
    );
  });

  it('rejects an unscaled value that is not a bigint', () => {
    expect(() => formatDecimal({ unscaled: 1 as unknown as bigint, scale: 0 })).toThrow(
      DecimalError,
    );
  });
});

describe('canonicalizeDecimal', () => {
  it('turns PostgreSQL output into the canonical form', () => {
    expect(canonicalizeDecimal('1.50')).toBe('1.5');
    expect(canonicalizeDecimal('-0.0')).toBe('0');
    expect(canonicalizeDecimal('86400')).toBe('86400');
  });
});

describe('compareDecimal', () => {
  it('orders values of different scales exactly', () => {
    const cmp = (a: string, b: string): number => compareDecimal(parseDecimal(a), parseDecimal(b));
    expect(cmp('1', '2')).toBe(-1);
    expect(cmp('2', '1')).toBe(1);
    expect(cmp('1.5', '1.50')).toBe(0);
    expect(cmp('0.1', '0.10000000000000000000001')).toBe(-1);
    expect(cmp('-1', '-0.5')).toBe(-1);
    expect(cmp('9007199254740993', '9007199254740992')).toBe(1);
  });
});

const canonicalDecimal = fc
  .tuple(fc.bigInt({ min: -(10n ** 40n), max: 10n ** 40n }), fc.integer({ min: 0, max: 30 }))
  .map(([unscaled, scale]) => formatDecimal({ unscaled, scale }));

describe('decimal round trips', () => {
  it('formatDecimal(parseDecimal(s)) is s for every canonical s', () => {
    fc.assert(
      fc.property(canonicalDecimal, (text) => {
        expect(formatDecimal(parseDecimal(text))).toBe(text);
      }),
    );
  });

  it('parseDecimal(formatDecimal(v)) is v for every normalized v', () => {
    fc.assert(
      fc.property(canonicalDecimal, (text) => {
        const value = parseDecimal(text);
        expect(parseDecimal(formatDecimal(value))).toEqual(value);
      }),
    );
  });

  it('trailing fractional zeros never change the value', () => {
    fc.assert(
      fc.property(canonicalDecimal, fc.integer({ min: 1, max: 5 }), (text, zeros) => {
        const padded = text.includes('.')
          ? text + '0'.repeat(zeros)
          : `${text}.${'0'.repeat(zeros)}`;
        expect(canonicalizeDecimal(padded)).toBe(text === '-0' ? '0' : text);
      }),
    );
  });

  it('compareDecimal agrees with BigInt comparison of the same scale', () => {
    fc.assert(
      fc.property(fc.bigInt(), fc.bigInt(), (a, b) => {
        const expected = a < b ? -1 : a > b ? 1 : 0;
        expect(compareDecimal({ unscaled: a, scale: 0 }, { unscaled: b, scale: 0 })).toBe(expected);
      }),
    );
  });
});
