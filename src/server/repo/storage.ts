import 'server-only';

import { RepoError } from './errors';

/** The one private Storage bucket (ADR 0002, "Storage categories"; ADR 0004). */
export const ATTACHMENTS_BUCKET = 'attachments';

/** A failed Storage call as a `RepoError` that names the object, with the original as its cause. */
export function storageFailure(operation: string, key: string, error: Error): RepoError {
  return new RepoError(
    'database',
    { table: `storage.${ATTACHMENTS_BUCKET}`, operation },
    `${key}: ${error.message}`,
    { cause: error },
  );
}
