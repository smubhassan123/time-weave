import 'server-only';

import { serviceRoleClient } from '@/server/supabase/service-role-client';

import type { Db } from './db';
import { RepoError } from './errors';

/** The one private Storage bucket (ADR 0002, "Storage categories"; ADR 0004). */
const BUCKET = 'attachments';

/**
 * Objects in the private `attachments` bucket. Storage is reached only with the service-role
 * client (ADR 0004), so unlike the table repositories this one is given that client, not the
 * author's session. Keys come from ids and hashes, never from file names.
 */
export function createArtifactRepo(db: Db) {
  return {
    /**
     * Writes a JSON object, replacing one that is already there. The release builder's graph
     * artifacts are named by their input hash and versions, so a second write has the same
     * content and replacing it is safe.
     */
    async putJson(key: string, value: unknown): Promise<void> {
      const { error } = await db.storage
        .from(BUCKET)
        .upload(key, JSON.stringify(value), { contentType: 'application/json', upsert: true });
      if (error !== null) {
        throw new RepoError(
          'database',
          { table: `storage.${BUCKET}`, operation: 'putJson' },
          `${key}: ${error.message}`,
          { cause: error },
        );
      }
    },
  };
}

export type ArtifactRepo = ReturnType<typeof createArtifactRepo>;

/**
 * The artifact repository over the service-role client, for a caller that holds no client of
 * its own (the publish route). Only repository files import the service-role client (ADR 0004).
 */
export function createServiceRoleArtifactRepo(): ArtifactRepo {
  return createArtifactRepo(serviceRoleClient());
}
