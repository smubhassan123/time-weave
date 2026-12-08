import type { ReactNode } from 'react';

import { AuthorShell } from '@/client/author/author-shell';
import { requireAuthorPage } from '@/server/auth';
import { previewEntryHref } from '@/server/preview';
import { createRepositories } from '@/server/repo';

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
  const author = await requireAuthorPage();
  const previewHref = await previewEntryHref(createRepositories(author.db));
  return (
    <AuthorShell signOut={signOutAction} previewHref={previewHref}>
      {children}
    </AuthorShell>
  );
}
