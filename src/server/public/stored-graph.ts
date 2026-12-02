import 'server-only';

import { z } from 'zod';

import type { PublishedRelease } from '@/server/repo/public-release';
import { compareText } from '@/shared/helpers';
import { decimalStringSchema, endpointSchema, idSchema } from '@/shared/model';
import { createQueries, groupFromPotential, parseRational } from '@/shared/timing';
import type {
  CompileOutput,
  Edge,
  Group,
  Point,
  Queries,
  QueryInput,
  SolveResult,
  Weight,
} from '@/shared/timing';

import type { PublicDeps } from './deps';

/**
 * Reads the engine's answers back from the stored graphs of a release (ADR 0004; plan 8.5).
 * A graph is written once per component result (`graphOf` in `src/server/release/results.ts`):
 * its points, its edges, and the feasible potential the solver found. Public reads never solve
 * or compile a rule: they restore each group from that potential (`groupFromPotential`) and ask
 * the engine's own queries (`createQueries`), so order and entailment are exactly what the
 * release builder's solve says, and an unknown order stays unknown. Two components share only
 * the calendar origin, so a question across them goes through it with the resolved windows.
 */

const weightSchema = z.strictObject({ value: decimalStringSchema, strict: z.int().min(0) });

/** The stored shape of a graph. */
const storedGraphSchema = z.strictObject({
  points: z.array(z.strictObject({ id: z.string(), eventId: idSchema, endpoint: endpointSchema })),
  edges: z.array(
    z.strictObject({
      from: z.string(),
      to: z.string(),
      ...weightSchema.shape,
      ruleId: z.string(),
    }),
  ),
  potential: z.record(z.string(), weightSchema),
});
type StoredGraph = z.infer<typeof storedGraphSchema>;

const weightOf = (stored: z.infer<typeof weightSchema>): Weight => ({
  value: parseRational(stored.value),
  strict: BigInt(stored.strict),
});

/** The engine's queries over some components of a release. */
export interface StoredQueries {
  readonly queries: Queries;
  /** Whether the event has this endpoint (an ongoing lifespan has no end). */
  readonly hasPoint: (pointId: string) => boolean;
}

function restore(resultId: string, graph: StoredGraph) {
  const points: Point[] = graph.points;
  const edges: Edge[] = graph.edges.map((edge) => ({
    from: edge.from,
    to: edge.to,
    weight: weightOf(edge),
    ruleId: edge.ruleId,
  }));
  const group: Group = {
    id: resultId,
    eventIds: [...new Set(points.map((point) => point.eventId))].sort(compareText),
    edges,
  };
  const potential = new Map(Object.entries(graph.potential).map(([id, w]) => [id, weightOf(w)]));
  const solved = groupFromPotential(
    group,
    points.map((point) => point.id).sort(compareText),
    potential,
  );
  return { points, group, solved, potential };
}

/** No records: enough for order and difference, which ask only of points. */
const NO_INPUT: QueryInput = { events: [], entities: [], participations: [] };

/**
 * The queries over these component results, which must be ones the release links. The graphs
 * are read from Storage by the keys the release's own `release_components` give. A cross-section
 * or a membership also needs the release's events, lives, and participations in `input`, as the
 * engine asks for them; order and difference need none.
 */
export async function loadQueries(
  deps: PublicDeps,
  release: PublishedRelease,
  componentResultIds: readonly string[],
  input: QueryInput = NO_INPUT,
): Promise<StoredQueries> {
  const keys = await deps.repos.timing.graphKeys(release, componentResultIds);
  const restored = await Promise.all(
    [...keys].map(async ([resultId, key]) =>
      restore(resultId, storedGraphSchema.parse(await deps.repos.artifacts.getJson(key))),
    ),
  );
  const points = restored.flatMap((part) => part.points);
  const groups = restored.map((part) => part.group);
  const compiled: CompileOutput = {
    points,
    edges: groups.flatMap((group) => group.edges),
    rules: [],
    groups,
    pendingRuleIds: [],
    issues: [],
  };
  const result: SolveResult = {
    groups: restored.map((part) => ({ ...part.solved, pendingRuleIds: [] })),
    pendingRuleIds: [],
    publishable: true,
    potential: new Map(restored.flatMap((part) => [...part.potential])),
  };
  const known = new Set(points.map((point) => point.id));
  return {
    queries: createQueries(input, compiled, result),
    hasPoint: (pointId) => known.has(pointId),
  };
}
