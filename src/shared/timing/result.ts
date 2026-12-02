import { compareText } from '@/shared/helpers';
import type { Numrange, NumrangeBounds } from '@/shared/model';

import type { Window } from './arcs';
import { compareRational, formatRational, negateRational } from './rational';
import type { Rational } from './rational';
import type { CompileOutput, Edge, Group, Point } from './types';
import type { Weight } from './weight';

/**
 * What every solver returns, and the code the solvers share: the result shapes, the window of a
 * point, the conflict deletion filter, and the assembly of a whole compile. The reference solver
 * (M16) and the production solver (M17) differ only in how they decide consistency and distances.
 */

/**
 * The possible window of one point. A `null` side is unbounded (never an unknown date), and an
 * unbounded side is never inclusive (ADR 0003). The bound kind is
 * `boundKind(toNumrangeBounds(window))` from the model; timing may not copy that rule.
 */
export type EndpointWindow = Window;

export interface ConsistentGroupResult {
  readonly groupId: string;
  readonly status: 'consistent';
  /** One window per point of the group, in point id order. */
  readonly windows: ReadonlyMap<string, EndpointWindow>;
  /**
   * The tightest bound on `to - from`, or `null` when it is unbounded. Both ids are points of
   * the group or `ORIGIN`; any other id throws a `RangeError`.
   */
  readonly bound: (from: string, to: string) => Weight | null;
}

/** No windows: an inconsistent group publishes nothing (plan 8.1). */
export interface InconsistentGroupResult {
  readonly groupId: string;
  readonly status: 'inconsistent';
  /** An irreducible incompatible set of compiled rule ids, sorted. It is not the smallest set. */
  readonly conflictRuleIds: readonly string[];
}

export type GroupResult = ConsistentGroupResult | InconsistentGroupResult;

export type GroupSolution<G extends GroupResult = GroupResult> = G & {
  /** Pending date rules of the events in this group. They add no bound (plan 5.11). */
  readonly pendingRuleIds: readonly string[];
};

export interface CompileResult<G extends GroupResult = GroupResult> {
  readonly groups: readonly GroupSolution<G>[];
  /** Every pending date rule, group or not: "normalization pending", never an empty window. */
  readonly pendingRuleIds: readonly string[];
  /** False when the compile had issues or any group is inconsistent. */
  readonly publishable: boolean;
}

/** The ids of a group's points (its events' start and end points that exist), sorted. */
export function groupPointIds(group: Group, points: readonly Point[]): string[] {
  const eventIds = new Set(group.eventIds);
  return points
    .filter((point) => eventIds.has(point.eventId))
    .map((point) => point.id)
    .sort(compareText);
}

/**
 * The window of a point from its shortest paths: `up` is the distance from `ORIGIN` to the
 * point, `down` the distance from the point to `ORIGIN`. A `null` distance is unbounded.
 */
export function pointWindow(up: Weight | null, down: Weight | null): EndpointWindow {
  return {
    lower: down === null ? null : negateRational(down.value),
    lowerInclusive: down !== null && down.strict === 0n,
    upper: up === null ? null : up.value,
    upperInclusive: up !== null && up.strict === 0n,
  };
}

/**
 * Deletion filter: starts from `initial`, an incompatible set of rule ids, drops each rule in
 * turn, and keeps it dropped when the rest are still incompatible. What remains is incompatible,
 * and removing any one of its rules makes it consistent. It is one actual conflict, not
 * necessarily the smallest (plan 8.6). `isInconsistent` decides for the edges of a rule subset.
 */
export function findConflict(
  edges: readonly Edge[],
  initial: Iterable<string>,
  isInconsistent: (edges: readonly Edge[]) => boolean,
): string[] {
  const conflict = new Set(initial);
  for (const ruleId of [...conflict].sort(compareText)) {
    const without = edges.filter((edge) => edge.ruleId !== ruleId && conflict.has(edge.ruleId));
    if (isInconsistent(without)) {
      conflict.delete(ruleId);
    }
  }
  return [...conflict].sort(compareText);
}

/** The window as the model's bound object, with decimal strings (sums are decimals). */
export function toNumrangeBounds(window: EndpointWindow): NumrangeBounds {
  return {
    lower: window.lower === null ? null : formatRational(window.lower),
    lowerInclusive: window.lowerInclusive,
    upper: window.upper === null ? null : formatRational(window.upper),
    upperInclusive: window.upperInclusive,
  };
}

/** The window, or the empty range when there is none (the definite core, plan 10.4). */
export function toNumrange(window: EndpointWindow | null): Numrange {
  return window === null ? { empty: true } : toNumrangeBounds(window);
}

/** A half-open `[from, to)` window of the axis, like a day or a year, must not be empty. */
export function assertSpan(from: Rational, to: Rational): void {
  if (compareRational(from, to) >= 0) {
    throw new RangeError('A span must end after it starts');
  }
}

/** The ids of pending date rules that target an event of the group. */
function pendingOf(compiled: CompileOutput, group: Group): string[] {
  const pending = new Set(compiled.pendingRuleIds);
  const eventIds = new Set(group.eventIds);
  return compiled.rules
    .filter(
      (rule) =>
        rule.kind === 'author' && pending.has(rule.id) && eventIds.has(rule.rule.eventA.eventId),
    )
    .map((rule) => rule.id)
    .sort(compareText);
}

/**
 * Solves every group of a compile with `solveGroup`. Windows of a consistent group are returned
 * even when other groups or the compile have problems, so the author can see them, but
 * `publishable` is false then (plan 8.1, 14.1 "Save with contradiction").
 */
export function solveCompile<G extends GroupResult>(
  compiled: CompileOutput,
  solveGroup: (group: Group) => G,
): CompileResult<G> {
  const groups = [...compiled.groups]
    .sort((a, b) => compareText(a.id, b.id))
    .map((group) => ({ ...solveGroup(group), pendingRuleIds: pendingOf(compiled, group) }));
  return {
    groups,
    pendingRuleIds: [...compiled.pendingRuleIds].sort(compareText),
    publishable: compiled.issues.length === 0 && groups.every((g) => g.status === 'consistent'),
  };
}
