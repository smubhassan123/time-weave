import 'server-only';

import { z } from 'zod';

import { isUnplaced } from '@/server/public/extent';
import type { ReleasePlan } from '@/server/release/plan';
import { createResultQueries, graphOf, rowsOf } from '@/server/release/results';
import type { ArtifactRepo } from '@/server/repo';
import type {
  PublicTimingRepo,
  PublicExplanation,
  PublicResolvedEvent,
} from '@/server/repo/public-timing';
import { boundKindSchema, endpointSchema, extentsOverlap } from '@/shared/model';

const sideSchema = z.enum(['lower', 'upper']);

type ReadyPlan = Extract<ReleasePlan, { status: 'ready' }>;

/**
 * The timing of the author's preview (M70): what the release builder would have written for the
 * plan (`rowsOf` and `graphOf` of `src/server/release/results.ts`), read straight from the solve
 * in memory. A group is turned into its rows and its graph only when something asks for one of
 * its events, and the answer is kept for the plan's life: a preview of a small workspace never
 * pays for the groups nobody opens.
 *
 * A group has the synthetic component result id `preview-result-{n}` (its place among the
 * plan's groups), its graph the key `preview-graph-{n}`, and an explanation the id
 * `{n}-{i}` as a uuid. Nothing is stored, so none of them outlives the plan.
 */

type Solved = ReturnType<typeof rowsOf>;

/** A uuid made of two numbers, for the ids the model's schemas read as ids. */
const syntheticId = (kind: number, group: number, index: number): string =>
  `00000000-0000-4000-8${String(kind).padStart(3, '0')}-${group.toString(16).padStart(6, '0')}${index
    .toString(16)
    .padStart(6, '0')}`;

export function createPreviewTiming(plan: ReadyPlan): {
  readonly timing: PublicTimingRepo;
  readonly artifacts: Pick<ArtifactRepo, 'getJson'>;
} {
  const { compiled, solved } = plan;
  const queries = (() => {
    let made: ReturnType<typeof createResultQueries> | undefined;
    return () => (made ??= createResultQueries(compiled, solved));
  })();
  const solvedGroups = new Map(solved.groups.map((group) => [group.groupId, group]));
  const groupOfEvent = new Map(
    compiled.groups.flatMap((group, index) => group.eventIds.map((id) => [id, index] as const)),
  );
  const rowsOfGroup = new Map<number, Solved>();
  const solvedRows = (index: number): Solved => {
    const kept = rowsOfGroup.get(index);
    if (kept !== undefined) {
      return kept;
    }
    const group = compiled.groups[index];
    const result = group === undefined ? undefined : solvedGroups.get(group.id);
    if (group === undefined || result?.status !== 'consistent') {
      throw new RangeError(`Group ${String(index)} was not solved`);
    }
    const rows = rowsOf(result, group.eventIds, queries());
    rowsOfGroup.set(index, rows);
    return rows;
  };

  const resultId = (index: number) => `preview-result-${String(index)}`;
  const graphKey = (index: number) => `preview-graph-${String(index)}`;
  const indexOfResult = (id: string): number | undefined => {
    const index = /^preview-result-(\d+)$/.exec(id)?.[1];
    return index === undefined ? undefined : Number(index);
  };

  const resolvedOf = (eventId: string): PublicResolvedEvent | undefined => {
    const index = groupOfEvent.get(eventId);
    const event =
      index === undefined
        ? undefined
        : solvedRows(index).events.find((candidate) => candidate.event_id === eventId);
    return index === undefined || event === undefined
      ? undefined
      : {
          componentResultId: resultId(index),
          eventId,
          start: event.start_window,
          end: event.end_window,
          startKind: boundKindSchema.parse(event.start_bound_kind),
          endKind: boundKindSchema.parse(event.end_bound_kind),
          possibleExtent: event.possible_extent,
        };
  };

  const timing: PublicTimingRepo = {
    resolved: (_release, eventIds, placement) =>
      Promise.resolve(
        [...new Set(eventIds)]
          .flatMap((id) => resolvedOf(id) ?? [])
          .filter((event) => {
            if (placement === undefined) {
              return true;
            }
            if (placement === 'unplaced') {
              return isUnplaced(event);
            }
            return (
              !isUnplaced(event) &&
              extentsOverlap(event.possibleExtent, {
                lower: placement.from,
                lowerInclusive: true,
                upper: placement.to,
                upperInclusive: false,
              })
            );
          })
          .sort((a, b) => (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0)),
      ),

    explanations: (_release, events) => {
      const found: PublicExplanation[] = [];
      for (const { componentResultId, eventId } of events) {
        const index = indexOfResult(componentResultId);
        if (index === undefined || groupOfEvent.get(eventId) !== index) {
          continue;
        }
        const { explanations } = solvedRows(index);
        explanations.forEach((explanation, position) => {
          if (explanation.event_id === eventId) {
            found.push({
              id: syntheticId(1, index, position),
              eventId,
              endpoint: endpointSchema.parse(explanation.endpoint),
              side: sideSchema.parse(explanation.side),
              chain: explanation.chain,
            });
          }
        });
      }
      return Promise.resolve(found);
    },

    graphKeys: (_release, ids) =>
      Promise.resolve(
        new Map(
          [...new Set(ids)].flatMap((id) => {
            const index = indexOfResult(id);
            return index === undefined || index >= compiled.groups.length
              ? []
              : [[id, graphKey(index)] as const];
          }),
        ),
      ),
  };

  const graphs = new Map<string, unknown>();
  const artifacts: Pick<ArtifactRepo, 'getJson'> = {
    getJson: (key) => {
      const index = /^preview-graph-(\d+)$/.exec(key)?.[1];
      const group = index === undefined ? undefined : compiled.groups[Number(index)];
      const result = group === undefined ? undefined : solvedGroups.get(group.id);
      if (group === undefined || result?.status !== 'consistent') {
        return Promise.reject(new RangeError(`There is no graph ${key} in the preview`));
      }
      const graph = graphs.get(key) ?? graphOf(compiled, group, result);
      graphs.set(key, graph);
      return Promise.resolve(graph);
    },
  };
  return { timing, artifacts };
}
