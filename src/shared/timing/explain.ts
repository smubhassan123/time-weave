import { compareText } from '@/shared/helpers';
import type { Derivation } from '@/shared/model';

import { ORIGIN } from './points';
import { findPotential } from './potential';
import { formatRational } from './rational';
import { createReach } from './reach';
import type { InconsistentGroupResult } from './result';
import type { SolveResult } from './solve';
import type { CompileOutput, Edge } from './types';
import { entailsOrder } from './weight';

/**
 * Explanations (plan 8.6): the proof behind a bound, an entailment, or a conflict, as data. A
 * derivation is the chain of edges of a shortest path (or of an incompatible cycle), each step
 * naming the compiled rule that owns the edge, so it refers to rule-version ids and built-in rule
 * ids (`builtin:implied:<participationId>`, `builtin:envelope:<authorRuleId>`, and so on, see
 * `CompileOutput.rules`) and never to text. Readable wording is a later milestone's job, and
 * localization never changes the proof. The model's `derivationSchema` is its stored shape.
 */

export interface Explanations {
  /**
   * Why a point cannot be later (`upper`) or earlier (`lower`) than its window says: the path from
   * `ORIGIN` to the point (`upper`, adding up to the upper bound) or from the point to `ORIGIN`
   * (`lower`, adding up to minus the lower bound). `null` for an unbounded side.
   */
  readonly bound: (point: string, side: 'lower' | 'upper') => Derivation | null;
  /**
   * Why `a <= b` (`a < b` when `strict`) holds in every solution: the path from `b` to `a`, which
   * adds up to a bound on `a - b` that is at most zero (below zero when strict). `null` when it
   * is not entailed.
   */
  readonly entailment: (a: string, b: string, strict: boolean) => Derivation | null;
}

function derive(edges: readonly Edge[]): Derivation {
  return {
    steps: edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ruleId: edge.ruleId,
      value: formatRational(edge.weight.value),
      strict: edge.weight.strict !== 0n,
    })),
    ruleIds: [...new Set(edges.map((edge) => edge.ruleId))].sort(compareText),
  };
}

/** Explanations of a production solve. Unknown points and inconsistent groups throw as in M18. */
export function createExplanations(compiled: CompileOutput, result: SolveResult): Explanations {
  const reach = createReach(compiled, result);
  const derivation = (edges: Edge[] | null): Derivation | null =>
    edges === null ? null : derive(edges);
  return {
    bound: (point, side) =>
      derivation(reach.path(ORIGIN, point, side === 'upper' ? 'forward' : 'backward')),
    entailment: (a, b, strict) =>
      entailsOrder(reach.weight(b, a, 'forward'), strict)
        ? derivation(reach.path(b, a, 'forward'))
        : null,
  };
}

/**
 * An actual incompatible chain for an inconsistent group (plan 8.6): a cycle among the edges of
 * its `conflictRuleIds` whose weights add up to below zero, and which uses every one of those
 * rules (the set is irreducible, so each is on every cycle). It is not necessarily the smallest.
 * Solving only these rules is inconsistent, and `ruleIds` of the chain is that set.
 */
export function explainConflict(
  compiled: CompileOutput,
  conflict: InconsistentGroupResult,
): Derivation {
  const ruleIds = new Set(conflict.conflictRuleIds);
  const group = compiled.groups.find((candidate) => candidate.id === conflict.groupId);
  if (group === undefined) {
    throw new RangeError(`${conflict.groupId} is not a group of this compile`);
  }
  const found = findPotential(
    [],
    group.edges.filter((edge) => ruleIds.has(edge.ruleId)),
  );
  if (found.status === 'feasible') {
    throw new RangeError(`The rules of group ${conflict.groupId} are not in conflict`);
  }
  return derive(found.cycle);
}
