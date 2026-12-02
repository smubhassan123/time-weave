import 'server-only';

import { z } from 'zod';

import type { Db, TableRow } from './db';
import type { JsonObject } from './operations';
import { decode, row } from './outcome';

export type SiteStateRow = TableRow<'site_state'>;

/**
 * What `advance_site_state` answers. A pointer that no longer equals the candidate's parent is
 * an expected outcome (a double click, or two open tabs), so it is returned, not thrown.
 */
const advanceResultSchema = z.discriminatedUnion('advanced', [
  z.object({ advanced: z.literal(true), number: z.number().int().min(1) }),
  z.object({ advanced: z.literal(false), current_release_id: z.string().nullable() }),
]);

export type AdvanceResult = z.infer<typeof advanceResultSchema>;

const at = (operation: string) => ({ table: 'site_state', operation });

/**
 * The live-release pointer. The author session has no write access to the table: its only
 * writer is the publish function `advance_site_state` (`security definer`), reached through
 * `advance`.
 */
export function createSiteStateRepo(db: Db) {
  return {
    /** The one row. `current_release_id` is `null` until the first release is published. */
    async get(): Promise<SiteStateRow> {
      return row(await db.from('site_state').select().eq('singleton', true).single(), at('get'));
    },

    /**
     * Publishes a candidate, in one transaction: gives it the next number and a publication
     * time, moves the pointer to it, and finishes the publish operation as `succeeded` with
     * `report`. When the pointer is no longer the candidate's parent, nothing is written and
     * the answer says so (`advanced: false`), and the caller finishes the operation. A release
     * that is missing or already published, an operation that is not the running publish of
     * this release's parent, and a caller who is not the author are thrown as `RepoError`.
     */
    async advance(
      releaseId: string,
      operationId: string,
      report: JsonObject,
    ): Promise<AdvanceResult> {
      const answer = row(
        await db.rpc('advance_site_state', {
          p_release_id: releaseId,
          p_operation_id: operationId,
          p_report: report,
        }),
        at('advance'),
      );
      return decode(() => advanceResultSchema.parse(answer), at('advance'), 'the answer');
    },
  };
}

export type SiteStateRepo = ReturnType<typeof createSiteStateRepo>;
