/**
 * Edge weights that keep strict "before" exact (plan §5.10).
 *
 * A weight is `value - strict·ε` for an infinitesimal `ε > 0`, stored as a rational value and a
 * count of strict steps. A closed bound `B - A <= hi` has weight `(hi, 0)`; a strict bound
 * `B - A < hi` has weight `(hi, 1)`. Weights compare lexicographically, and no epsilon or day
 * subtraction is ever used.
 */

import { addRational, compareRational, negateRational, ZERO } from './rational';
import type { Rational } from './rational';

export interface Weight {
  readonly value: Rational;
  readonly strict: bigint;
}

export const ZERO_WEIGHT: Weight = { value: ZERO, strict: 0n };

/** The weight of one edge: `(value, 1)` when the bound is strict, `(value, 0)` when it is closed. */
export function weight(value: Rational, strict: boolean): Weight {
  return { value, strict: strict ? 1n : 0n };
}

/** Walks two edges in a row: values add, and so do strict counts. */
export function addWeight(a: Weight, b: Weight): Weight {
  return { value: addRational(a.value, b.value), strict: a.strict + b.strict };
}

/** The opposite weight, used to take a potential away when reweighting. */
export function negateWeight(a: Weight): Weight {
  return { value: negateRational(a.value), strict: -a.strict };
}

/** Compares by value first. On equal values, more strict steps is smaller. */
export function compareWeight(a: Weight, b: Weight): -1 | 0 | 1 {
  const byValue = compareRational(a.value, b.value);
  if (byValue !== 0) {
    return byValue;
  }
  if (a.strict === b.strict) {
    return 0;
  }
  return a.strict > b.strict ? -1 : 1;
}

/** True when the weight is below zero: a negative cycle, or a zero-sum cycle with a strict edge. */
export function isNegativeWeight(a: Weight): boolean {
  return compareWeight(a, ZERO_WEIGHT) < 0;
}

/**
 * Whether a bound on `x - y` entails `x <= y` (`x < y` when `strict`): the bound is at most zero
 * (below zero when strict). A `null` bound is unbounded and entails nothing.
 */
export function entailsOrder(bound: Weight | null, strict: boolean): boolean {
  if (bound === null) {
    return false;
  }
  const side = compareWeight(bound, ZERO_WEIGHT);
  return strict ? side < 0 : side <= 0;
}
