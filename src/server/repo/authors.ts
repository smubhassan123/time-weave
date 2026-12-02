import 'server-only';

import type { Db } from './db';
import { fromPostgrest } from './errors';

/**
 * Whether the caller is the author. The `authors` table has no grants for the API roles
 * (ADR 0004), so this asks the database's own `is_author()`, which is true only for the one
 * author row and a signed-in session (`aal1` or `aal2`, ADR 0006).
 */
export function createAuthorRepo(db: Db) {
  return {
    async isAuthor(): Promise<boolean> {
      const { data, error } = await db.rpc('is_author');
      if (error !== null) {
        throw fromPostgrest(error, { table: 'authors', operation: 'isAuthor' });
      }
      return data;
    },
  };
}
