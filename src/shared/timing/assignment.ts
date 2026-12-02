import { compareText } from '@/shared/helpers';

import { ORIGIN } from './points';
import {
  addRational,
  compareRational,
  divideRational,
  negateRational,
  scaleRational,
  ZERO,
} from './rational';
import type { Rational } from './rational';
import type { SolveResult } from './solve';
import type { CompileOutput } from './types';

/**
 * One possible arrangement (plan 8.7): a complete assignment of an exact value to every point,
 * in axis seconds. `ORIGIN` is the fixed zero and is not in the map. The values are for display
 * and for checking only: a group no date anchors still gets values, and they never become stored
 * dates (plan 1.5).
 */
export type Assignment = ReadonlyMap<string, Rational>;

const ONE: Rational = { num: 1n, den: 1n };

/**
 * The full rule checker (plan 8.7): the ids of the compiled rules a complete assignment breaks,
 * sorted, and empty when it satisfies every one of them. It reads only the compile's edges
 * (`to - from <= value`, strictly `<` for a strict edge), so a closed bound, an open one, and a
 * built-in rule are checked the same way, and it never trusts a solver.
 *
 * The assignment must give a value to every point of the compile and to nothing else, or it throws
 * a `RangeError`: a missing value is an error, never a guess.
 */
export function checkAssignment(compiled: CompileOutput, values: Assignment): string[] {
  const pointIds = new Set(compiled.points.map((point) => point.id));
  for (const id of values.keys()) {
    if (!pointIds.has(id)) {
      throw new RangeError(`${id} is not a point`);
    }
  }
  const valueOf = (id: string): Rational => {
    const value = id === ORIGIN ? ZERO : values.get(id);
    if (value === undefined) {
      throw new RangeError(`The assignment has no value for ${id}`);
    }
    return value;
  };
  for (const id of pointIds) {
    valueOf(id);
  }
  const broken = new Set<string>();
  for (const edge of compiled.edges) {
    const difference = addRational(valueOf(edge.to), negateRational(valueOf(edge.from)));
    const order = compareRational(difference, edge.weight.value);
    if (order > 0 || (order === 0 && edge.weight.strict > 0n)) {
      broken.add(edge.ruleId);
    }
  }
  return [...broken].sort(compareText);
}

/**
 * A complete feasible assignment from the production solve, or `null` when a group is
 * inconsistent (nothing is feasible, so nothing is shown). A point's potential is `value - k·ε`
 * for an infinitesimal `ε` (`Weight`); this picks an exact rational `δ`, small enough that every
 * strict edge holds strictly and every closed one still holds, and gives the point `value - k·δ`.
 * The midpoint of the windows does not work: `0 <= X < Y <= 1` gives both the same midpoint.
 *
 * The result always passes `checkAssignment`, and each value lies in its point's window. If it
 * ever did not, this throws instead of returning a witness that breaks a rule.
 */
export function findArrangement(compiled: CompileOutput, result: SolveResult): Assignment | null {
  if (result.groups.some((group) => group.status === 'inconsistent')) {
    return null;
  }
  const potentialOf = (id: string) => {
    const found = result.potential.get(id);
    if (found === undefined) {
      throw new RangeError(`${id} has no potential`);
    }
    return found;
  };
  // A feasible potential has `p(to) <= p(from) + w`. In reals, with `a = value(to) - value(from) -
  // w` and `b = strict(to) - strict(from) - w.strict`, an edge holds when `a <= b·δ`, where
  // feasibility gives `a < 0`, or `a = 0` and `b >= 0`. Only `a < 0` and `b < 0` limits `δ`.
  let delta = ONE;
  for (const edge of compiled.edges) {
    const from = potentialOf(edge.from);
    const to = potentialOf(edge.to);
    const slack = addRational(to.value, negateRational(addRational(from.value, edge.weight.value)));
    const strictSlack = to.strict - from.strict - edge.weight.strict;
    if (slack.num < 0n && strictSlack < 0n) {
      const limit = divideRational(slack, strictSlack);
      delta = compareRational(limit, delta) < 0 ? limit : delta;
    }
  }
  const values = new Map<string, Rational>();
  for (const point of compiled.points) {
    const found = potentialOf(point.id);
    values.set(
      point.id,
      addRational(found.value, negateRational(scaleRational(delta, found.strict))),
    );
  }
  const broken = checkAssignment(compiled, values);
  if (broken.length > 0) {
    throw new Error(`The arrangement breaks ${broken.join(', ')}`);
  }
  return values;
}
