import { SECONDS_PER_DAY } from '@/shared/calendar';
import type { ElapsedDefinition } from '@/shared/model';

import { negateRational, parseRational, scaleRational, ZERO } from './rational';
import type { Rational } from './rational';
import type { Edge } from './types';
import { weight } from './weight';

/** An edge before it is assigned to a rule. */
export type Arc = Omit<Edge, 'ruleId'>;

/** A bound on a difference. A `null` side is unbounded and its flag is false. */
export interface Window {
  readonly lower: Rational | null;
  readonly lowerInclusive: boolean;
  readonly upper: Rational | null;
  readonly upperInclusive: boolean;
}

/** `a <= b`, or `a < b` when strict: `a - b <= 0` is the edge `b -> a`. */
export function lessEq(a: string, b: string, strict: boolean): Arc[] {
  return [{ from: b, to: a, weight: weight(ZERO, strict) }];
}

export function same(a: string, b: string): Arc[] {
  return [...lessEq(a, b, false), ...lessEq(b, a, false)];
}

/**
 * `lower <= b - a <= upper` (plan 8.2): a closed upper bound is the edge `a -> b` with weight
 * `upper`, a lower bound is `b -> a` with weight `-lower`, and an open side is strict.
 */
export function diffBound(a: string, b: string, window: Window): Arc[] {
  const arcs: Arc[] = [];
  if (window.upper !== null) {
    arcs.push({ from: a, to: b, weight: weight(window.upper, !window.upperInclusive) });
  }
  if (window.lower !== null) {
    arcs.push({
      from: b,
      to: a,
      weight: weight(negateRational(window.lower), !window.lowerInclusive),
    });
  }
  return arcs;
}

/** Reads decimal-string bounds (axis seconds) exactly. */
export function windowOf(bounds: {
  readonly lower: string | null;
  readonly lowerInclusive: boolean;
  readonly upper: string | null;
  readonly upperInclusive: boolean;
}): Window {
  return {
    lower: bounds.lower === null ? null : parseRational(bounds.lower),
    lowerInclusive: bounds.lowerInclusive,
    upper: bounds.upper === null ? null : parseRational(bounds.upper),
    upperInclusive: bounds.upperInclusive,
  };
}

const SECONDS_PER_UNIT: Record<ElapsedDefinition['unit'], bigint> = {
  seconds: 1n,
  minutes: 60n,
  hours: 3600n,
  days: BigInt(SECONDS_PER_DAY),
};

/** The closed window `min .. max` of an elapsed quantity, in seconds. A missing side is open. */
export function elapsedWindow(elapsed: ElapsedDefinition): Window {
  const seconds = SECONDS_PER_UNIT[elapsed.unit];
  const side = (amount: string | null): Rational | null =>
    amount === null ? null : scaleRational(parseRational(amount), seconds);
  return {
    lower: side(elapsed.min),
    lowerInclusive: elapsed.min !== null,
    upper: side(elapsed.max),
    upperInclusive: elapsed.max !== null,
  };
}
