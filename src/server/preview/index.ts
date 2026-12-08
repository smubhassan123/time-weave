import 'server-only';

/**
 * The author's preview (M70): the workspace as it stands, read through the reader's own pages.
 * It is one more release, `PREVIEW_RELEASE`, whose repositories are answered from a plan in
 * memory (`createPreviewRepos`), never from the release tables, and never stored.
 *
 * It is the one exception to "public pages read no workspace data and no cookies" (ADR 0004,
 * rule 4): it is reached only through `/author/preview`, built only for the signed-in author
 * (`currentPreview` asks `requireAuthor` first), and never put in a cache that outlives the
 * server instance's memory of the newest edit (`readPreview`).
 */
import { requireAuthor } from '@/server/auth/require-author';
import type { Author } from '@/server/auth/require-author';
import { AppError } from '@/server/http/errors';
import { createRepositories, createServiceRoleAttachmentRepo } from '@/server/repo';
import type { PublicRepos } from '@/server/repo/public-reads';

import { includeDraftsSetting } from './include-drafts';
import { readPreview } from './preview';
import type { Preview } from './preview';

export { previewEntryHref } from './entry';
export { INCLUDE_DRAFTS_COOKIE, includeDraftsSetting, saveIncludeDrafts } from './include-drafts';
export type { Preview } from './preview';

/** The preview as the signed-in author's choice of drafts makes it. A visitor who is not the author is refused. */
export async function currentPreview(author?: Author): Promise<Preview> {
  const { db } = author ?? (await requireAuthor());
  const repos = createRepositories(db);
  return readPreview(
    {
      repos,
      newestEdit: async () => (await repos.workspaceEdits.listRecent(1))[0]?.id ?? null,
      files: createServiceRoleAttachmentRepo(),
    },
    await includeDraftsSetting(),
  );
}

/** The repositories of the preview, or a refusal when the workspace has problems it cannot be drawn with. */
export async function previewRepos(): Promise<PublicRepos> {
  const preview = await currentPreview();
  if (preview.status === 'blocked') {
    throw new AppError(
      'conflict',
      'The workspace has problems, so it cannot be previewed. Fix them, or preview the ready items only.',
    );
  }
  return preview.repos;
}
