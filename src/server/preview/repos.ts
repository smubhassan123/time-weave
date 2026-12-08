import 'server-only';

import type { ReleasePlan } from '@/server/release/plan';
import { RepoError } from '@/server/repo';
import type { AttachmentRepo } from '@/server/repo';
import type { RoleRecord } from '@/server/repo/public-content';
import type { PublicRepos } from '@/server/repo/public-reads';
import { previewRelease } from '@/server/repo/public-release';
import { PREVIEW_RELEASE } from '@/shared/model';

import { createPreviewContent } from './content';
import { createPreviewFiles } from './files';
import { createPreviewLinks } from './links';
import { createPreviewTiming } from './timing';

/** What a plan does not hold: the author's roles (live, as a release reads them) and the bytes of files. */
export type PreviewFiles = Pick<AttachmentRepo, 'download'>;

interface PreviewContext {
  readonly roles: ReadonlyMap<string, RoleRecord>;
  readonly files: PreviewFiles;
}

/**
 * `PublicRepos` over a plan that is ready, in memory (M70): what the reader's pages read, with
 * the meaning each read has against a published release. The plan is the only release there is,
 * so the number `PREVIEW_RELEASE` names it and every other number is not found.
 */
export function createPreviewRepos(
  plan: Extract<ReleasePlan, { status: 'ready' }>,
  context: PreviewContext,
): PublicRepos {
  const release = previewRelease();
  const { timing, artifacts } = createPreviewTiming(plan);
  return {
    release: (number) =>
      number === PREVIEW_RELEASE
        ? Promise.resolve(release)
        : Promise.reject(
            new RepoError(
              'not_found',
              { table: 'releases', operation: 'previewRelease' },
              `release ${String(number)} is not the preview`,
            ),
          ),
    currentRelease: () => Promise.resolve(release),
    content: createPreviewContent(plan.manifest, context.roles),
    links: createPreviewLinks(plan.manifest),
    timing,
    artifacts,
    ...createPreviewFiles(plan.manifest, context.files),
  };
}
