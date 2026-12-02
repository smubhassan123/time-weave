import type { ReactNode } from 'react';

import { requireAuthorPage } from '@/server/auth';

// Never prerendered: the check reads the visitor's session, and a build has no environment.
export const dynamic = 'force-dynamic';

/**
 * Every author page except sign-in sits in this group, so none renders without the author
 * (AGENTS.md section 2). The API routes check on their own (`authorRoute`), so this guard is
 * the page's convenience, not the only protection.
 */
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await requireAuthorPage();
  return children;
}
