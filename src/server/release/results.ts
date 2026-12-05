import 'server-only';

import { inChunks } from '@/server/helpers/in-chunks';
import type { NewComponentResult, ResolvedEvent, ResultExplanation } from '@/server/repo';
import { NORMALIZER_VERSION } from '@/shared/calendar';
import { boundKind, derivationSchema } from '@/shared/model';
import type { NumrangeBounds } from '@/shared/model';
import {
  COMPILER_VERSION,
  SOLVER_VERSION,
  createExplanations,
  createOccupancy,
  formatRational,
  pointId,
  toNumrange,
  toNumrangeBounds,
} from '@/shared/timing';
import type {
  CompileOutput,
  ConsistentSolveGroup,
  Group,
  SolveResult,
  Weight,
} from '@/shared/timing';
import type { Json } from '@/shared/types';

import type { ReleaseDeps } from './deps';
import { groupInputHash, groupPoints } from './input-hash';

/** The three versions that, with its input hash, identify a reusable result (plan 8.4 step 7). */
export const RESULT_VERSIONS = {
  normalizer_version: NORMALIZER_VERSION,
  compiler_version: COMPILER_VERSION,
  solver_version: SOLVER_VERSION,
} as const;

/** The end of an ongoing lifespan, which has no end point: unbounded, and never inclusive. */
const NO_END: NumrangeBounds = {
  lower: null,
  lowerInclusive: false,
  upper: null,
  upperInclusive: false,
};

/** Where the compiled graph of a group is stored (ADR 0002, "Storage categories"). */
export function graphKey(inputHash: string): string {
  return `graphs/${inputHash}/${NORMALIZER_VERSION}-${COMPILER_VERSION}-${SOLVER_VERSION}.json`;
}

const potentialOf = (weight: Weight) => ({
  value: formatRational(weight.value),
  strict: Number(weight.strict),
});

/** The compiled graph and a feasible potential of a group, for order and difference queries. */
export function graphOf(compiled: CompileOutput, group: Group, solved: ConsistentSolveGroup) {
  return {
    points: groupPoints(compiled, group),
    edges: group.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ...potentialOf(edge.weight),
      ruleId: edge.ruleId,
    })),
    potential: Object.fromEntries(
      [...solved.potential].map(([id, weight]) => [id, potentialOf(weight)]),
    ),
  };
}

/** The engine's queries over a solve that `rowsOf` reads the rows of a result from. */
export function createResultQueries(compiled: CompileOutput, solved: SolveResult) {
  return {
    occupancy: createOccupancy(compiled, solved),
    explanations: createExplanations(compiled, solved),
  };
}

/** The resolved events and explanations of a solved group (plan 8.5, 8.6, 10.4). */
export function rowsOf(
  group: ConsistentSolveGroup,
  eventIds: readonly string[],
  queries: ReturnType<typeof createResultQueries>,
): { events: Omit<ResolvedEvent, 'component_result_id'>[]; explanations: ResultExplanation[] } {
  const events: Omit<ResolvedEvent, 'component_result_id'>[] = [];
  const explanations: ResultExplanation[] = [];
  for (const eventId of eventIds) {
    const start = group.windows.get(pointId(eventId, 'start'));
    if (start === undefined) {
      throw new RangeError(`${eventId} has no start in group ${group.groupId}`);
    }
    const end = group.windows.get(pointId(eventId, 'end'));
    const startBounds = toNumrangeBounds(start);
    const endBounds = end === undefined ? NO_END : toNumrangeBounds(end);
    const { possibleExtent, definiteCore } = queries.occupancy.occupancy(eventId);
    events.push({
      event_id: eventId,
      start_window: startBounds,
      end_window: endBounds,
      start_bound_kind: boundKind(startBounds),
      end_bound_kind: boundKind(endBounds),
      possible_extent: toNumrangeBounds(possibleExtent),
      definite_core: toNumrange(definiteCore),
    });
    for (const endpoint of ['start', 'end'] as const) {
      if (!group.windows.has(pointId(eventId, endpoint))) {
        continue;
      }
      for (const side of ['lower', 'upper'] as const) {
        const derivation = queries.explanations.bound(pointId(eventId, endpoint), side);
        if (derivation !== null) {
          // Validated here, so an explanation the database cannot read is never stored.
          const chain = derivationSchema.parse(derivation) as unknown as Json;
          explanations.push({ event_id: eventId, endpoint, side, chain });
        }
      }
    }
  }
  return { events, explanations };
}

export interface GroupResults {
  /** One component result id per group, in group order. */
  readonly resultIds: readonly string[];
  readonly reusedResultIds: readonly string[];
  readonly newResultIds: readonly string[];
}

/**
 * Plan 7.5 steps 4 and 6: a component result for every group. A result already stored for the
 * group's input hash and the three versions is reused as it is. Any other is written (its graph
 * to Storage first, then the result with its events and explanations in one transaction), so a
 * crash never leaves a result that a later build would reuse with parts missing. Nothing is
 * linked to a release here: the results stay unreachable until the candidate links them, and
 * until M22 moves the pointer.
 */
export async function writeResults(
  deps: ReleaseDeps,
  compiled: CompileOutput,
  solved: SolveResult,
): Promise<GroupResults> {
  const hashes = compiled.groups.map((group) => groupInputHash(compiled, group));
  const stored = new Map(
    (
      await inChunks(hashes, (chunk) => deps.repos.results.findByHashes(chunk, RESULT_VERSIONS))
    ).map((result) => [result.input_hash, result.id]),
  );

  const queries = createResultQueries(compiled, solved);
  const solvedGroups = new Map(solved.groups.map((group) => [group.groupId, group]));
  const resultIds: string[] = [];
  const reusedResultIds: string[] = [];
  const newResultIds: string[] = [];
  for (const [index, group] of compiled.groups.entries()) {
    const inputHash = hashes[index];
    const known = inputHash === undefined ? undefined : stored.get(inputHash);
    if (known !== undefined) {
      resultIds.push(known);
      reusedResultIds.push(known);
      continue;
    }
    const result = solvedGroups.get(group.id);
    if (inputHash === undefined || result?.status !== 'consistent') {
      throw new RangeError(`Group ${group.id} was not solved`);
    }
    const { events, explanations } = rowsOf(result, group.eventIds, queries);
    const key = graphKey(inputHash);
    await deps.artifacts.putJson(key, graphOf(compiled, group, result));
    const row: NewComponentResult = {
      input_hash: inputHash,
      ...RESULT_VERSIONS,
      point_count: groupPoints(compiled, group).length,
      edge_count: group.edges.length,
      graph_artifact_key: key,
    };
    const id = await deps.repos.results.write(row, events, explanations);
    resultIds.push(id);
    newResultIds.push(id);
  }
  return { resultIds, reusedResultIds, newResultIds };
}
