import 'server-only';

import { AppError } from '@/server/http';
import { createRepositories } from '@/server/repo';
import type { Repositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { fillTemplate, plural } from '@/shared/helpers';
import type { EditSaved, MarkAllReadyRequest } from '@/shared/model';
import { strings } from '@/shared/strings';

import { draftItems } from './changes';
import { saveEditWithoutCheck } from './edit';
import { readEntities } from './entities';
import { workspaceItems } from './overview';

const text = strings.author.workspace.changes.markAll;

/**
 * Marks every draft ready (those of `request.type` only, when it names one) as one edit made of
 * `set_readiness` operations, so it is one entry in the edit history and Undo reverses it whole.
 * A lifespan event follows its entity, so only the entity gets an operation. With no draft to
 * mark it refuses rather than save an empty edit.
 */
export async function markAllReadyFrom(
  repos: Repositories,
  request: MarkAllReadyRequest,
): Promise<EditSaved> {
  const drafts = draftItems(await workspaceItems(repos, await readEntities(repos)), request.type);
  if (drafts.length === 0) {
    throw new AppError('unprocessable', text.none);
  }
  return saveEditWithoutCheck(repos, {
    summary: fillTemplate(text.summary, {
      things: plural(drafts.length, text.things[request.type ?? 'all']),
    }),
    operations: drafts.map((item) => ({
      op: 'set_readiness',
      type: item.type,
      id: item.id,
      readiness: 'ready',
    })),
  });
}

/** `POST /author/edits/ready`. */
export function markAllAuthorReady(
  db: SessionClient,
  request: MarkAllReadyRequest,
): Promise<EditSaved> {
  return markAllReadyFrom(createRepositories(db), request);
}
