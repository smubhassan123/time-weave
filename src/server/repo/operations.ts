import 'server-only';

import type { Json } from '@/shared/types';

import type { Db, TableInsert, TableRow } from './db';
import { listAll, maybeRow, row, rows } from './outcome';

export type OperationRow = TableRow<'operations'>;

/** A publish request starts `running`, with `started_at` set by the database. */
export type NewOperation = Pick<TableInsert<'operations'>, 'kind' | 'parent_release_id' | 'notes'>;

/** The `report` column is always a JSON object. */
export type JsonObject = Record<string, Json | undefined>;

type FailureReason = NonNullable<OperationRow['failure_reason']>;

/**
 * How a running operation ends. A succeeded operation names its release; a blocked or failed
 * one names a reason. `finished_at` is the caller's audit timestamp. Once finished, the row is
 * frozen by a trigger.
 */
export type OperationOutcome =
  | {
      readonly status: 'succeeded';
      readonly release_id: string;
      readonly finished_at: string;
      readonly report?: JsonObject;
      readonly notes?: string | null;
    }
  | {
      readonly status: 'blocked' | 'failed';
      readonly failure_reason: FailureReason;
      readonly finished_at: string;
      readonly release_id?: string | null;
      readonly report?: JsonObject;
      readonly notes?: string | null;
    };

const at = (operation: string) => ({ table: 'operations', operation });

/** Publish operations. The state machine that decides when to finish one belongs to M22. */
export function createOperationRepo(db: Db) {
  return {
    async get(id: string): Promise<OperationRow | null> {
      return maybeRow(await db.from('operations').select().eq('id', id).maybeSingle(), at('get'));
    },

    /** The operations still running, oldest first. */
    async listRunning(): Promise<OperationRow[]> {
      return listAll(
        () =>
          db.from('operations').select().eq('status', 'running').order('started_at').order('id'),
        at('listRunning'),
      );
    },

    /** The newest operations first, at most `limit` of them. */
    async listRecent(limit: number): Promise<OperationRow[]> {
      return rows(
        await db
          .from('operations')
          .select()
          .order('started_at', { ascending: false })
          .order('id', { ascending: false })
          .limit(limit),
        at('listRecent'),
      );
    },

    async start(operation: NewOperation): Promise<OperationRow> {
      return row(
        await db
          .from('operations')
          .insert({
            kind: operation.kind,
            parent_release_id: operation.parent_release_id ?? null,
            notes: operation.notes ?? null,
            status: 'running',
          })
          .select()
          .single(),
        at('start'),
      );
    },

    async finish(id: string, outcome: OperationOutcome): Promise<OperationRow> {
      const { status, finished_at: finishedAt, report, notes, release_id: releaseId } = outcome;
      return row(
        await db
          .from('operations')
          .update({
            status,
            finished_at: finishedAt,
            ...(releaseId === undefined ? {} : { release_id: releaseId }),
            ...(report === undefined ? {} : { report }),
            ...(notes === undefined ? {} : { notes }),
            ...(outcome.status === 'succeeded' ? {} : { failure_reason: outcome.failure_reason }),
          })
          .eq('id', id)
          .select()
          .maybeSingle(),
        at('finish'),
      );
    },
  };
}

export type OperationRepo = ReturnType<typeof createOperationRepo>;
