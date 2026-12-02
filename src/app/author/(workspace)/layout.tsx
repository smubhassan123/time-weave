import type { ReactNode } from 'react';

import { AuthorShell } from '@/client/author/author-shell';
import { requireAuthorPage } from '@/server/auth';

import { signOutAction } from './actions';

// Never prerendered: the check reads the visitor's session, and a build has no environment.
export const dynamic = 'force-dynamic';

/**
 * Every author page except sign-in sits in this group, so none renders without the author
 * (AGENTS.md section 2). Next.js does not run a layout again when the visitor moves between
 * pages that share it, so each page checks the author itself too (`requireAuthorPage`). The API
 * routes check on their own (`authorRoute`).
 */
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await requireAuthorPage();
  return <AuthorShell signOut={signOutAction}>{children}</AuthorShell>;
}
