import 'server-only';

import { canonicalizeDecimal } from '@/shared/helpers';
import { numrangeBoundsSchema } from '@/shared/model';
import type { EmptyNumrange, Numrange, NumrangeBounds } from '@/shared/model';

/**
 * Mapper between PostgreSQL `numrange` text and the bound object of ADR 0003.
 *
 * The decoder reads what PostgreSQL prints: `empty`, or an opening `[` or `(`, an optional
 * lower bound, a comma, an optional upper bound, and a closing `]` or `)`. It does not trim,
 * lowercase, or repair anything. The encoder writes the same grammar with no spaces.
 * Bounds are exact decimal strings and never pass through a JavaScript `number`.
 */

/** Thrown for malformed range text or an invalid bound object. */
export class NumrangeError extends Error {
  override readonly name = 'NumrangeError';
}

export function isEmptyNumrange(range: Numrange): range is EmptyNumrange {
  return 'empty' in range;
}

function shown(text: string): string {
  return JSON.stringify(text.length > 80 ? `${text.slice(0, 80)}...` : text);
}

function canonicalBound(text: string | null, side: 'lower' | 'upper'): string | null {
  if (text === null) {
    return null;
  }
  try {
    return canonicalizeDecimal(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new NumrangeError(`Invalid ${side} bound: ${reason}`);
  }
}

/**
 * Canonicalizes both sides, then checks the invariants of ADR 0003 with the model's schema
 * (the one definition of them) and returns the bound object with canonical bounds.
 */
function validate(bounds: NumrangeBounds): NumrangeBounds {
  const canonical = {
    lower: canonicalBound(bounds.lower, 'lower'),
    lowerInclusive: bounds.lowerInclusive,
    upper: canonicalBound(bounds.upper, 'upper'),
    upperInclusive: bounds.upperInclusive,
  };
  const result = numrangeBoundsSchema.safeParse(canonical);
  if (!result.success) {
    throw new NumrangeError(result.error.issues[0]?.message ?? 'Invalid bound object');
  }
  return result.data;
}

/** Reads PostgreSQL `numrange` text. Use {@link parseNonEmptyNumrange} where empty is invalid. */
export function parseNumrange(text: string): Numrange {
  if (text === 'empty') {
    return { empty: true };
  }
  const open = text[0];
  const close = text[text.length - 1];
  if ((open !== '[' && open !== '(') || (close !== ']' && close !== ')') || text.length < 3) {
    throw new NumrangeError(`Malformed numrange ${shown(text)}`);
  }
  const inner = text.slice(1, -1);
  const parts = inner.split(',');
  const [lowerText, upperText] = parts;
  if (parts.length !== 2 || lowerText === undefined || upperText === undefined) {
    throw new NumrangeError(`Malformed numrange ${shown(text)}: expected exactly one comma`);
  }
  try {
    return validate({
      lower: lowerText === '' ? null : lowerText,
      lowerInclusive: open === '[',
      upper: upperText === '' ? null : upperText,
      upperInclusive: close === ']',
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new NumrangeError(`Invalid numrange ${shown(text)}: ${reason}`);
  }
}

/** Reads `numrange` text that must not be empty (every window except `definite_core`). */
export function parseNonEmptyNumrange(text: string): NumrangeBounds {
  const range = parseNumrange(text);
  if (isEmptyNumrange(range)) {
    throw new NumrangeError('An empty range is not allowed here');
  }
  return range;
}

/**
 * Writes `numrange` text, for example `[100,100]`, `(100,)`, `[0,86400)`, `(,)`, or `empty`.
 * Refuses an inclusive unbounded side, `lower > upper`, and equal bounds unless both sides
 * are inclusive, so it never produces `empty` by accident. Bounds are written canonically.
 */
export function formatNumrange(range: Numrange): string {
  if (isEmptyNumrange(range)) {
    return 'empty';
  }
  const { lower, upper, lowerInclusive, upperInclusive } = validate(range);
  return `${lowerInclusive ? '[' : '('}${lower ?? ''},${upper ?? ''}${upperInclusive ? ']' : ')'}`;
}
