import 'server-only';

import { checkWorkspace } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { deleteEntity } from '@/server/workspace';
import type { DeleteEntityResponse } from '@/shared/model';

/**
 * Deletes the entity for good (see `deleteEntity`) and answers with the workspace check of what
 * is left, which reports any text that still mentions it. A refusal throws
 * `WorkspaceEditError`, which the route wrapper maps.
 */
export async function deleteEntityFrom(
  repos: Repositories,
  entityId: string,
): Promise<DeleteEntityResponse> {
  await deleteEntity({ repos, now: () => new Date().toISOString() }, entityId);
  return { check: await checkWorkspace(repos) };
}

/** `POST /author/entities/{id}/delete`. */
export function deleteAuthorEntity(
  db: SessionClient,
  entityId: string,
): Promise<DeleteEntityResponse> {
  return deleteEntityFrom(createRepositories(db), entityId);
}
