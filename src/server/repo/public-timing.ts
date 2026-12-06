import 'server-only';

import { z } from 'zod';

import { parseNonEmptyNumrange } from '@/server/codec/numrange';
import { FILTERS_PER_REQUEST, inChunks } from '@/server/helpers/in-chunks';
import { boundKindSchema, endpointSchema } from '@/shared/model';
import type { BoundKind, Endpoint, NumrangeBounds } from '@/shared/model';
import type { Json } from '@/shared/types';

import type { Db } from './db';
import { decode, rows } from './outcome';
import type { PublishedRelease } from './public-release';

/**
 * What the public API reads of the timing results of one published release (ADR 0004). A
 * result is reached only through `release_components` of the release, never by its own id.
 */

/** The resolved timing of one event, windows decoded. */
export interface PublicResolvedEvent {
  readonly componentResultId: string;
  readonly eventId: string;
  readonly start: NumrangeBounds;
  readonly end: NumrangeBounds;
  readonly startKind: BoundKind;
  readonly endKind: BoundKind;
  readonly possibleExtent: NumrangeBounds;
}

export interface PublicExplanation {
  readonly id: string;
  readonly eventId: string;
  readonly endpoint: Endpoint;
  readonly side: 'lower' | 'upper';
  /** The stored derivation, or `null` when it is large enough to be stored as an artifact. */
  readonly chain: Json | null;
}

/** Where a viewport query looks: windows that overlap `[from, to)`, or the unplaced events. */
export type Placement = { readonly from: string | null; readonly to: string | null } | 'unplaced';

const RESOLVED =
  'component_result_id, event_id, start_window, end_window, start_bound_kind, end_bound_kind, possible_extent, component_results!inner (release_components!inner (release_id))';

const sideSchema = z.enum(['lower', 'upper']);

const at = (table: string, operation: string) => ({ table, operation });

const text = (value: unknown, column: string): string => {
  if (typeof value !== 'string') {
    throw new TypeError(`${column} is not text`);
  }
  return value;
};

export function createPublicTimingRepo(db: Db) {
  return {
    /**
     * The resolved events of these events in the release, in event id order. `placement` keeps
     * the events whose possible extent overlaps a window (never a fully unbounded one: it must
     * not match every date, plan 6.7), or only the fully unbounded ones.
     */
    async resolved(
      release: PublishedRelease,
      eventIds: readonly string[],
      placement?: Placement,
    ): Promise<PublicResolvedEvent[]> {
      const context = at('resolved_events', 'resolved');
      const found = await inChunks([...new Set(eventIds)], async (chunk) => {
        const query = db
          .from('resolved_events')
          .select(RESOLVED)
          .eq('component_results.release_components.release_id', release.id)
          .in('event_id', chunk);
        const placed =
          placement === undefined
            ? query
            : placement === 'unplaced'
              ? query.eq('start_bound_kind', 'unbounded').eq('end_bound_kind', 'unbounded')
              : query
                  .or('start_bound_kind.neq.unbounded,end_bound_kind.neq.unbounded')
                  .overlaps('possible_extent', `[${placement.from ?? ''},${placement.to ?? ''})`);
        return rows(await placed.limit(chunk.length), context);
      });
      return found
        .map((event) =>
          decode(
            () => ({
              componentResultId: event.component_result_id,
              eventId: event.event_id,
              start: parseNonEmptyNumrange(text(event.start_window, 'start_window')),
              end: parseNonEmptyNumrange(text(event.end_window, 'end_window')),
              startKind: boundKindSchema.parse(event.start_bound_kind),
              endKind: boundKindSchema.parse(event.end_bound_kind),
              possibleExtent: parseNonEmptyNumrange(text(event.possible_extent, 'possible_extent')),
            }),
            context,
            `resolved event ${event.event_id}`,
          ),
        )
        .sort((a, b) => (a.eventId < b.eventId ? -1 : a.eventId > b.eventId ? 1 : 0));
    },

    /** The explanations of resolved events the release holds. */
    async explanations(
      release: PublishedRelease,
      events: readonly Pick<PublicResolvedEvent, 'componentResultId' | 'eventId'>[],
    ): Promise<PublicExplanation[]> {
      const found = await inChunks(
        [...events],
        async (chunk) =>
          rows(
            await db
              .from('bound_explanations')
              .select(
                'id, event_id, endpoint, side, chain, resolved_events!inner (component_results!inner (release_components!inner (release_id)))',
              )
              .eq('resolved_events.component_results.release_components.release_id', release.id)
              .or(
                chunk
                  .map(
                    (event) =>
                      `and(component_result_id.eq.${event.componentResultId},event_id.eq.${event.eventId})`,
                  )
                  .join(','),
              )
              .limit(chunk.length * 4),
            at('bound_explanations', 'explanations'),
          ),
        FILTERS_PER_REQUEST,
      );
      return found.map((explanation) => ({
        id: explanation.id,
        eventId: explanation.event_id,
        endpoint: endpointSchema.parse(explanation.endpoint),
        side: sideSchema.parse(explanation.side),
        chain: explanation.chain,
      }));
    },

    /** The Storage key of each component result's graph, by result id. */
    async graphKeys(
      release: PublishedRelease,
      componentResultIds: readonly string[],
    ): Promise<Map<string, string>> {
      const found = await inChunks([...new Set(componentResultIds)], async (chunk) =>
        rows(
          await db
            .from('release_components')
            .select('component_result_id, component_results (graph_artifact_key)')
            .eq('release_id', release.id)
            .in('component_result_id', chunk)
            .limit(chunk.length),
          at('release_components', 'graphKeys'),
        ),
      );
      return new Map(
        found.map((link) => [link.component_result_id, link.component_results.graph_artifact_key]),
      );
    },
  };
}

export type PublicTimingRepo = ReturnType<typeof createPublicTimingRepo>;
