import { compareText } from '@/shared/helpers';
import type { NumrangeBounds } from '@/shared/model';

import type { Window } from './arcs';
import { ORIGIN } from './points';
import { formatRational, negateRational } from './rational';
import type { CompileOutput, Edge, Group, Point } from './types';
import { addWeight, compareWeight, isNegativeWeight, ZERO_WEIGHT } from './weight';
import type { Weight } from './weight';

/**
 * The reference solver (plan 8.4 steps 1 and 2): the simple, trusted oracle that every faster
 * solver is checked against. It closes each group with plain Floyd-Warshall over exact strict
 * weights, so clarity matters here and speed does not.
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
   * The tightest closure bound on `to - from`, or `null` when it is unbounded. Both ids are
   * points of the group or `ORIGIN`; any other id throws a `RangeError`.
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

export type GroupSolution = GroupResult & {
  /** Pending date rules of the events in this group. They add no bound (plan 5.11). */
  readonly pendingRuleIds: readonly string[];
};

export interface ReferenceResult {
  readonly groups: readonly GroupSolution[];
  /** Every pending date rule, group or not: "normalization pending", never an empty window. */
  readonly pendingRuleIds: readonly string[];
  /** False when the compile had issues or any group is inconsistent. */
  readonly publishable: boolean;
}

/** Shortest known weight from one point to another; a missing entry is +infinity. */
type Distances = Map<string, Map<string, Weight>>;

function distanceOf(dist: Distances, from: string, to: string): Weight | null {
  return dist.get(from)?.get(to) ?? null;
}

function keepTighter(dist: Distances, from: string, to: string, candidate: Weight): void {
  const known = distanceOf(dist, from, to);
  if (known !== null && compareWeight(candidate, known) >= 0) {
    return;
  }
  const row = dist.get(from) ?? new Map<string, Weight>();
  row.set(to, candidate);
  dist.set(from, row);
}

/** All-pairs shortest paths over `ids` and `edges`. The diagonal starts at zero. */
function close(ids: readonly string[], edges: readonly Edge[]): Distances {
  const dist: Distances = new Map();
  for (const id of ids) {
    keepTighter(dist, id, id, ZERO_WEIGHT);
  }
  for (const edge of edges) {
    keepTighter(dist, edge.from, edge.to, edge.weight);
  }
  for (const via of ids) {
    for (const from of ids) {
      const first = distanceOf(dist, from, via);
      if (first === null) {
        continue;
      }
      for (const to of ids) {
        const second = distanceOf(dist, via, to);
        if (second !== null) {
          keepTighter(dist, from, to, addWeight(first, second));
        }
      }
    }
  }
  return dist;
}

/** A negative diagonal entry is a negative cycle, or a zero-sum cycle with a strict edge. */
function isInconsistent(dist: Distances, ids: readonly string[]): boolean {
  return ids.some((id) => {
    const cycle = distanceOf(dist, id, id);
    return cycle !== null && isNegativeWeight(cycle);
  });
}

/**
 * Deletion filter: drops each rule in turn, and keeps it dropped when the rest are still
 * incompatible. What remains is incompatible, and removing any one of its rules makes it
 * consistent. It is one actual conflict, not necessarily the smallest (plan 8.6).
 */
function findConflict(ids: readonly string[], edges: readonly Edge[]): string[] {
  const conflict = new Set(edges.map((edge) => edge.ruleId));
  for (const ruleId of [...conflict].sort(compareText)) {
    const without = edges.filter((edge) => edge.ruleId !== ruleId && conflict.has(edge.ruleId));
    if (isInconsistent(close(ids, without), ids)) {
      conflict.delete(ruleId);
    }
  }
  return [...conflict].sort(compareText);
}

function pointWindow(dist: Distances, pointId: string): EndpointWindow {
  const up = distanceOf(dist, ORIGIN, pointId);
  const down = distanceOf(dist, pointId, ORIGIN);
  return {
    lower: down === null ? null : negateRational(down.value),
    lowerInclusive: down !== null && down.strict === 0n,
    upper: up === null ? null : up.value,
    upperInclusive: up !== null && up.strict === 0n,
  };
}

/** Solves one group. `points` is every point of the compile; only this group's events are used. */
export function solveGroupReference(group: Group, points: readonly Point[]): GroupResult {
  const pointIds = points
    .filter((point) => group.eventIds.includes(point.eventId))
    .map((point) => point.id)
    .sort(compareText);
  // Every point takes part, even one with no edge, and the origin is part of every group.
  const ids = [ORIGIN, ...pointIds];
  const dist = close(ids, group.edges);

  if (isInconsistent(dist, ids)) {
    return {
      groupId: group.id,
      status: 'inconsistent',
      conflictRuleIds: findConflict(ids, group.edges),
    };
  }
  return {
    groupId: group.id,
    status: 'consistent',
    windows: new Map(pointIds.map((id) => [id, pointWindow(dist, id)])),
    bound: (from, to) => {
      for (const id of [from, to]) {
        if (!ids.includes(id)) {
          throw new RangeError(`${id} is not a point of group ${group.id}`);
        }
      }
      return distanceOf(dist, from, to);
    },
  };
}

/** The window as the model's bound object, with decimal strings (closure sums are decimals). */
export function toNumrangeBounds(window: EndpointWindow): NumrangeBounds {
  return {
    lower: window.lower === null ? null : formatRational(window.lower),
    lowerInclusive: window.lowerInclusive,
    upper: window.upper === null ? null : formatRational(window.upper),
    upperInclusive: window.upperInclusive,
  };
}

/** The ids of pending date rules that target an event of the group. */
function pendingOf(compiled: CompileOutput, group: Group): string[] {
  const pending = new Set(compiled.pendingRuleIds);
  return compiled.rules
    .filter(
      (rule) =>
        rule.kind === 'author' &&
        pending.has(rule.id) &&
        group.eventIds.includes(rule.rule.eventA.eventId),
    )
    .map((rule) => rule.id)
    .sort(compareText);
}

/**
 * Solves every group of a compile. Windows of a consistent group are returned even when other
 * groups or the compile have problems, so the author can see them, but `publishable` is false
 * then (plan 8.1, 14.1 "Save with contradiction").
 */
export function solveReference(compiled: CompileOutput): ReferenceResult {
  const groups = [...compiled.groups]
    .sort((a, b) => compareText(a.id, b.id))
    .map((group) => ({
      ...solveGroupReference(group, compiled.points),
      pendingRuleIds: pendingOf(compiled, group),
    }));
  return {
    groups,
    pendingRuleIds: [...compiled.pendingRuleIds].sort(compareText),
    publishable: compiled.issues.length === 0 && groups.every((g) => g.status === 'consistent'),
  };
}
