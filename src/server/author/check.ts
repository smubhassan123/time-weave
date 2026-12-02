import 'server-only';

import { checkWorkspace } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import type { CheckResponse } from '@/shared/model';

/** `GET /author/check`: the current consistency of the workspace (plan 7.2). */
export function checkAuthorWorkspace(db: SessionClient): Promise<CheckResponse> {
  return checkWorkspace(createRepositories(db));
}
