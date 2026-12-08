import { redirect } from 'next/navigation';

import { requireAuthorPage } from '@/server/auth';
import { previewEntryHref } from '@/server/preview';
import { createRepositories } from '@/server/repo';

// Reads the visitor's session, so it is never prerendered.
export const dynamic = 'force-dynamic';

/**
 * `GET /author/preview`, where the author header's "Preview" opens (M70): the weave of the first
 * life of the workspace, or the author's overview when there is none. The life is found only when
 * the link is followed, so the author's other pages read nothing for it.
 */
export async function GET(): Promise<never> {
  const author = await requireAuthorPage();
  redirect((await previewEntryHref(createRepositories(author.db))) ?? '/author');
}
