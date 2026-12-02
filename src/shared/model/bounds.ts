import { z } from 'zod';

import { canonicalizeDecimal, compareDecimal, DecimalError, parseDecimal } from '@/shared/helpers';

/**
 * Coordinates on the time axis and the windows built from them (ADR 0003). A coordinate is a
 * canonical decimal string, never a `number`. `null` means an unbounded side and nothing else.
 */

function isCanonicalDecimal(text: string): boolean {
  try {
    return canonicalizeDecimal(text) === text;
  } catch (error) {
    if (error instanceof DecimalError) {
      return false;
    }
    throw error;
  }
}

/**
 * Compares two decimal strings exactly. Returns `null` when either is not canonical: the field
 * checks report that, and object-level checks run even after a field has failed.
 */
export function compareDecimalStrings(a: string, b: string): number | null {
  if (!isCanonicalDecimal(a) || !isCanonicalDecimal(b)) {
    return null;
  }
  return compareDecimal(parseDecimal(a), parseDecimal(b));
}

/** Canonical form: `^-?(0|[1-9][0-9]*)(\.[0-9]*[1-9])?$`. Rejects `NaN`, `Infinity`, and `1.50`. */
export const decimalStringSchema = z.string().refine(isCanonicalDecimal, {
  error: 'Expected a canonical decimal string such as "-42521587200" or "0.5"',
});

/**
 * A window with both inclusivity flags. A `null` side is unbounded and must not be inclusive.
 * With both sides present, `lower <= upper`, and equal sides mean a singleton with both
 * sides inclusive (anything else would be empty).
 */
export const numrangeBoundsSchema = z
  .strictObject({
    lower: decimalStringSchema.nullable(),
    lowerInclusive: z.boolean(),
    upper: decimalStringSchema.nullable(),
    upperInclusive: z.boolean(),
  })
  .superRefine((bounds, ctx) => {
    if (bounds.lower === null && bounds.lowerInclusive) {
      ctx.addIssue({
        code: 'custom',
        path: ['lowerInclusive'],
        message: 'An unbounded lower side cannot be inclusive',
      });
    }
    if (bounds.upper === null && bounds.upperInclusive) {
      ctx.addIssue({
        code: 'custom',
        path: ['upperInclusive'],
        message: 'An unbounded upper side cannot be inclusive',
      });
    }
    if (bounds.lower === null || bounds.upper === null) {
      return;
    }
    const order = compareDecimalStrings(bounds.lower, bounds.upper);
    if (order === null) {
      return;
    }
    if (order > 0) {
      ctx.addIssue({
        code: 'custom',
        message: `The lower bound ${bounds.lower} is greater than the upper bound ${bounds.upper}`,
      });
    } else if (order === 0 && !(bounds.lowerInclusive && bounds.upperInclusive)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'Equal bounds must be a singleton with both sides inclusive; otherwise it is empty',
      });
    }
  });
export type NumrangeBounds = z.infer<typeof numrangeBoundsSchema>;

/** The empty range. */
export const emptyNumrangeSchema = z.strictObject({ empty: z.literal(true) });
export type EmptyNumrange = z.infer<typeof emptyNumrangeSchema>;

/** A window or the empty range. Use it only for `definite_core`; every other window is non-empty. */
export const numrangeSchema = z.union([numrangeBoundsSchema, emptyNumrangeSchema]);
export type Numrange = z.infer<typeof numrangeSchema>;

export const BOUND_KINDS = ['exact', 'bounded', 'lower_only', 'upper_only', 'unbounded'] as const;
export const boundKindSchema = z.enum(BOUND_KINDS);
export type BoundKind = z.infer<typeof boundKindSchema>;

/** The one rule that derives a bound kind from a window (ADR 0003, `tw_bound_kind` in SQL). */
export function boundKind(window: NumrangeBounds): BoundKind {
  const { lower, upper } = window;
  if (lower === null && upper === null) {
    return 'unbounded';
  }
  if (upper === null) {
    return 'lower_only';
  }
  if (lower === null) {
    return 'upper_only';
  }
  const singleton =
    window.lowerInclusive &&
    window.upperInclusive &&
    compareDecimal(parseDecimal(lower), parseDecimal(upper)) === 0;
  return singleton ? 'exact' : 'bounded';
}
