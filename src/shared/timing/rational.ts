/**
 * Exact rational numbers for the timing engine (plan §5.10, ADR 0003).
 *
 * A value is a pair of `bigint`s, `num / den`. No `number` is ever involved, so nothing rounds.
 * Values returned by this file are always normalized: `den > 0`, `gcd(num, den) = 1`, and zero
 * is `0/1`, so two equal values are structurally equal.
 */

import { formatDecimal, parseDecimal } from '@/shared/helpers';
import type { Decimal } from '@/shared/helpers';

export interface Rational {
  readonly num: bigint;
  readonly den: bigint;
}

/** Thrown when a rational cannot be written as a decimal. Bad input text throws `DecimalError`. */
export class RationalError extends Error {
  override readonly name = 'RationalError';
}

export const ZERO: Rational = { num: 0n, den: 1n };

const TWO = 2n;
const FIVE = 5n;
const TEN = 10n;

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x;
}

function normalize(num: bigint, den: bigint): Rational {
  if (num === 0n) {
    return ZERO;
  }
  const divisor = gcd(num, den);
  const sign = den < 0n ? -1n : 1n;
  return { num: (sign * num) / divisor, den: (sign * den) / divisor };
}

/** Converts an exact decimal to a rational, with no floating-point step. */
export function rationalFromDecimal(value: Decimal): Rational {
  return normalize(value.unscaled, TEN ** BigInt(value.scale));
}

/**
 * Reads decimal axis text (ADR 0003) with `parseDecimal`, so `NaN`, `Infinity`, empty text,
 * exponents, and whitespace are rejected with its `DecimalError`.
 */
export function parseRational(text: string): Rational {
  return rationalFromDecimal(parseDecimal(text));
}

export function addRational(a: Rational, b: Rational): Rational {
  return normalize(a.num * b.den + b.num * a.den, a.den * b.den);
}

/** Multiplies by a whole number, for example to turn minutes into seconds. */
export function scaleRational(a: Rational, factor: bigint): Rational {
  return normalize(a.num * factor, a.den);
}

/** Divides by a whole number other than zero. */
export function divideRational(a: Rational, divisor: bigint): Rational {
  if (divisor === 0n) {
    throw new RangeError('Cannot divide a rational by zero');
  }
  return normalize(a.num, a.den * divisor);
}

export function negateRational(a: Rational): Rational {
  return { num: -a.num, den: a.den };
}

/** Compares two values exactly: -1 when `a < b`, 0 when equal, 1 when `a > b`. */
export function compareRational(a: Rational, b: Rational): -1 | 0 | 1 {
  const left = a.num * b.den;
  const right = b.num * a.den;
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}

/** Writes the canonical decimal text. Throws `RationalError` when the value does not terminate. */
export function formatRational(value: Rational): string {
  let rest = value.den;
  let twos = 0;
  let fives = 0;
  while (rest % TWO === 0n) {
    rest /= TWO;
    twos += 1;
  }
  while (rest % FIVE === 0n) {
    rest /= FIVE;
    fives += 1;
  }
  if (rest !== 1n) {
    throw new RationalError(
      `${value.num.toString()}/${value.den.toString()} is not a terminating decimal`,
    );
  }
  const scale = twos > fives ? twos : fives;
  return formatDecimal({ unscaled: (value.num * TEN ** BigInt(scale)) / value.den, scale });
}

/** The value as numerator and denominator strings, which never round (plan 8.7). */
export function rationalFraction(value: Rational): { numerator: string; denominator: string } {
  return { numerator: value.num.toString(), denominator: value.den.toString() };
}
