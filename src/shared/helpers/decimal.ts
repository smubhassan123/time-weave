/**
 * Exact decimal numbers for coordinates on the time axis (ADR 0003, "Decimal strings").
 *
 * A value is a pair of an unscaled `bigint` and a scale: `value = unscaled / 10^scale`. No
 * `number` is ever involved, so a coordinate of any length survives a round trip unchanged.
 * Values returned by this file are always normalized: the scale is the smallest that holds
 * the value (no trailing fractional zeros), and zero is `{ unscaled: 0n, scale: 0 }`.
 */

export interface Decimal {
  readonly unscaled: bigint;
  readonly scale: number;
}

/** Thrown for any text or value that is not a finite exact decimal. */
export class DecimalError extends Error {
  override readonly name = 'DecimalError';
}

/** What PostgreSQL prints for a finite `numeric`, which is a superset of the canonical form. */
const READABLE = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;

const SPECIAL_VALUES = new Set(['NaN', 'Infinity', '-Infinity']);

const TEN = 10n;

function describe(text: string): string {
  const shown = text.length > 40 ? `${text.slice(0, 40)}...` : text;
  return JSON.stringify(shown);
}

function normalize(unscaled: bigint, scale: number): Decimal {
  if (unscaled === 0n) {
    return { unscaled: 0n, scale: 0 };
  }
  let digits = unscaled;
  let places = scale;
  while (places > 0 && digits % TEN === 0n) {
    digits /= TEN;
    places -= 1;
  }
  return { unscaled: digits, scale: places };
}

function assertValid(value: Decimal): void {
  if (typeof value.unscaled !== 'bigint') {
    throw new DecimalError('A decimal needs a bigint unscaled value');
  }
  if (!Number.isSafeInteger(value.scale) || value.scale < 0) {
    throw new DecimalError('A decimal scale must be a non-negative integer');
  }
}

/**
 * Reads decimal text. Accepts the canonical form and what PostgreSQL prints (`1.50`, `-0.0`),
 * and returns the normalized value. Rejects everything else, including `NaN`, `Infinity`,
 * exponents, a plus sign, leading zeros, and surrounding whitespace. It never repairs input.
 */
export function parseDecimal(text: string): Decimal {
  if (SPECIAL_VALUES.has(text)) {
    throw new DecimalError(`${text} is not a finite decimal`);
  }
  if (!READABLE.test(text)) {
    throw new DecimalError(`${describe(text)} is not a decimal number`);
  }
  const dot = text.indexOf('.');
  const scale = dot === -1 ? 0 : text.length - dot - 1;
  const digits = dot === -1 ? text : text.slice(0, dot) + text.slice(dot + 1);
  return normalize(BigInt(digits), scale);
}

/** Writes the canonical form: `^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$`. */
export function formatDecimal(value: Decimal): string {
  assertValid(value);
  const { unscaled, scale } = normalize(value.unscaled, value.scale);
  const negative = unscaled < 0n;
  const digits = (negative ? -unscaled : unscaled).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale);
  return `${negative ? '-' : ''}${whole}${scale > 0 ? `.${fraction}` : ''}`;
}

/** Reads decimal text and writes it back in canonical form (`1.50` becomes `1.5`). */
export function canonicalizeDecimal(text: string): string {
  return formatDecimal(parseDecimal(text));
}

/** Compares two values exactly: negative when `a < b`, zero when equal, positive when `a > b`. */
export function compareDecimal(a: Decimal, b: Decimal): number {
  assertValid(a);
  assertValid(b);
  const scale = Math.max(a.scale, b.scale);
  const left = a.unscaled * TEN ** BigInt(scale - a.scale);
  const right = b.unscaled * TEN ** BigInt(scale - b.scale);
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}
