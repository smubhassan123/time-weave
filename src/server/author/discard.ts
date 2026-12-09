import 'server-only';

import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { previewDiscard, workspaceDepsOf } from '@/server/workspace';
import type { DiscardPreview, DiscardQuery } from '@/shared/model';

/**
 * `GET /author/discard-preview`: what "Discard changes" would do to an item, worked out from the
 * live release's pin and the current revisions. It writes nothing. A refusal (never published,
 * archived, no changes) is the one the edit itself would give, mapped by the route wrapper.
 */
export function previewAuthorDiscard(
  db: SessionClient,
  query: DiscardQuery,
): Promise<DiscardPreview> {
  return previewDiscard(workspaceDepsOf(createRepositories(db)), query);
}
