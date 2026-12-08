import 'server-only';

import { logMetric } from '@/server/helpers/log-metric';
import type { StageTimer } from '@/server/helpers/stage-timer';
import { checkWorkspace } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import type { CheckResponse } from '@/shared/model';

/** `GET /author/check`: the current consistency of the workspace (plan 7.2). */
export async function checkAuthorWorkspace(
  db: SessionClient,
  timer: StageTimer,
): Promise<CheckResponse> {
  const check = await checkWorkspace(createRepositories(db), timer);
  logMetric('author_check', { status: check.status, ...timer.fields() });
  return check;
}
