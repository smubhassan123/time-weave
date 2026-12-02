import 'server-only';

import { formatNumrange, parseNonEmptyNumrange, parseNumrange } from '@/server/codec/numrange';
import type { Numrange, NumrangeBounds } from '@/server/codec/numrange';

import type { Db, TableInsert, TableRow } from './db';
import { decode, done, listAll, maybeRow, row } from './outcome';

export type ComponentResultRow = TableRow<'component_results'>;
export type NewComponentResult = Pick<
  TableInsert<'component_results'>,
  | 'input_hash'
  | 'normalizer_version'
  | 'compiler_version'
  | 'solver_version'
  | 'point_count'
  | 'edge_count'
  | 'graph_artifact_key'
>;

/** The four versions that, with the input hash, identify a reusable result (plan 7.5). */
export type ResultKey = Pick<
  ComponentResultRow,
  'input_hash' | 'normalizer_version' | 'compiler_version' | 'solver_version'
>;

/**
 * A solved event with its windows decoded. Every window keeps both inclusion flags. The start,
 * end and extent windows are never empty; `definite_core` may be (`{ empty: true }`). The bound
 * kinds are written as the engine derived them; the database checks they agree with the
 * windows.
 */
export type ResolvedEvent = Omit<
  TableRow<'resolved_events'>,
  'start_window' | 'end_window' | 'possible_extent' | 'definite_core'
> & {
  readonly start_window: NumrangeBounds;
  readonly end_window: NumrangeBounds;
  readonly possible_extent: NumrangeBounds;
  readonly definite_core: Numrange;
};

export type ExplanationRow = TableRow<'bound_explanations'>;
export type NewExplanation = TableInsert<'bound_explanations'>;

const at = (table: string, operation: string) => ({ table, operation });

function decodeResolved(raw: TableRow<'resolved_events'>, operation: string): ResolvedEvent {
  const context = at('resolved_events', operation);
  const text = (value: unknown, column: string): string => {
    if (typeof value !== 'string') {
      throw new TypeError(`${column} is not text`);
    }
    return value;
  };
  return decode(
    () => ({
      ...raw,
      start_window: parseNonEmptyNumrange(text(raw.start_window, 'start_window')),
      end_window: parseNonEmptyNumrange(text(raw.end_window, 'end_window')),
      possible_extent: parseNonEmptyNumrange(text(raw.possible_extent, 'possible_extent')),
      definite_core: parseNumrange(text(raw.definite_core, 'definite_core')),
    }),
    context,
    `resolved event ${raw.event_id} of result ${raw.component_result_id}`,
  );
}

function encodeResolved(event: ResolvedEvent): TableInsert<'resolved_events'> {
  return decode(
    () => ({
      ...event,
      start_window: formatNumrange(event.start_window),
      end_window: formatNumrange(event.end_window),
      possible_extent: formatNumrange(event.possible_extent),
      definite_core: formatNumrange(event.definite_core),
    }),
    at('resolved_events', 'insertResolvedEvents'),
    `resolved event ${event.event_id} to write`,
  );
}

/**
 * Component results and what they hold. All three tables are write-once: a result, its
 * resolved events and its explanations are never updated. Write order matters, because the
 * database freezes a result's children once a release links it:
 * 1. `insertResult`, 2. `insertResolvedEvents`, 3. `insertExplanations`, then link it with
 * `ReleaseRepo.linkComponents`. Explanations follow the events they refer to.
 */
export function createResultRepo(db: Db) {
  return {
    async get(id: string): Promise<ComponentResultRow | null> {
      return maybeRow(
        await db.from('component_results').select().eq('id', id).maybeSingle(),
        at('component_results', 'get'),
      );
    },

    /** Finds a stored result for these inputs so the builder can reuse it. */
    async findByKey(key: ResultKey): Promise<ComponentResultRow | null> {
      return maybeRow(
        await db
          .from('component_results')
          .select()
          .eq('input_hash', key.input_hash)
          .eq('normalizer_version', key.normalizer_version)
          .eq('compiler_version', key.compiler_version)
          .eq('solver_version', key.solver_version)
          .maybeSingle(),
        at('component_results', 'findByKey'),
      );
    },

    async insertResult(result: NewComponentResult): Promise<ComponentResultRow> {
      return row(
        await db
          .from('component_results')
          .insert({
            input_hash: result.input_hash,
            normalizer_version: result.normalizer_version,
            compiler_version: result.compiler_version,
            solver_version: result.solver_version,
            point_count: result.point_count,
            edge_count: result.edge_count,
            graph_artifact_key: result.graph_artifact_key,
          })
          .select()
          .single(),
        at('component_results', 'insertResult'),
      );
    },

    /** The resolved events of the given results, in a stable order. */
    async listResolvedEvents(componentResultIds: readonly string[]): Promise<ResolvedEvent[]> {
      if (componentResultIds.length === 0) {
        return [];
      }
      const found = await listAll(
        () =>
          db
            .from('resolved_events')
            .select()
            .in('component_result_id', [...componentResultIds])
            .order('component_result_id')
            .order('event_id'),
        at('resolved_events', 'listResolvedEvents'),
      );
      return found.map((event) => decodeResolved(event, 'listResolvedEvents'));
    },

    /** Writes a result's events before it is linked to a release. */
    async insertResolvedEvents(events: readonly ResolvedEvent[]): Promise<void> {
      if (events.length === 0) {
        return;
      }
      const encoded = events.map(encodeResolved);
      done(
        await db.from('resolved_events').insert(encoded),
        at('resolved_events', 'insertResolvedEvents'),
      );
    },

    async listExplanations(componentResultIds: readonly string[]): Promise<ExplanationRow[]> {
      if (componentResultIds.length === 0) {
        return [];
      }
      return listAll(
        () =>
          db
            .from('bound_explanations')
            .select()
            .in('component_result_id', [...componentResultIds])
            .order('component_result_id')
            .order('event_id')
            .order('endpoint')
            .order('side'),
        at('bound_explanations', 'listExplanations'),
      );
    },

    /** Writes explanations for events already written with `insertResolvedEvents`. */
    async insertExplanations(explanations: readonly NewExplanation[]): Promise<void> {
      if (explanations.length === 0) {
        return;
      }
      done(
        await db.from('bound_explanations').insert([...explanations]),
        at('bound_explanations', 'insertExplanations'),
      );
    },
  };
}

export type ResultRepo = ReturnType<typeof createResultRepo>;
