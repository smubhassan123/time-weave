import 'server-only';

import type { Db, TableRow } from './db';
import { row } from './outcome';

export type SiteStateRow = TableRow<'site_state'>;

/**
 * The live-release pointer, read-only. The author session has no write access to it: only the
 * publish function (M22, `security definer`) moves it, so this repository has no write method.
 */
export function createSiteStateRepo(db: Db) {
  return {
    /** The one row. `current_release_id` is `null` until the first release is published. */
    async get(): Promise<SiteStateRow> {
      return row(await db.from('site_state').select().eq('singleton', true).single(), {
        table: 'site_state',
        operation: 'get',
      });
    },
  };
}

export type SiteStateRepo = ReturnType<typeof createSiteStateRepo>;
