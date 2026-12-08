import 'server-only';

import { checkOfPlan, planRelease } from '@/server/release';
import type { ReleaseRepos } from '@/server/release';
import type { RoleRecord } from '@/server/repo/public-content';
import type { PublicRepos } from '@/server/repo/public-reads';
import { roleTimingPropertySchema } from '@/shared/model';
import type { CheckResponse } from '@/shared/model';

import { createPlanCache } from './plan-cache';
import { createPreviewRepos } from './repos';
import type { PreviewFiles } from './repos';

/** What the preview reads the workspace through: the session's repositories, and the files. */
export interface PreviewSource {
  readonly repos: ReleaseRepos & {
    readonly roles: Pick<ReleaseRepos['roles'], 'list'>;
  };
  /** The id of the newest workspace edit, or `null` before the first. */
  readonly newestEdit: () => Promise<string | null>;
  readonly files: PreviewFiles;
}

/** The preview as the workspace stands: its repositories, or why it cannot be drawn. */
export type Preview = {
  readonly includeDrafts: boolean;
  /** When the plan was made, as an audit timestamp (ISO 8601, UTC). */
  readonly updatedAt: string;
} & (
  | { readonly status: 'ready'; readonly repos: PublicRepos }
  | { readonly status: 'blocked'; readonly check: CheckResponse }
);

const previews = createPlanCache<Preview>((preview) => preview.status === 'ready');

/**
 * The plan of the workspace as it stands (drafts in, or only what the next publish would
 * hold), as the repositories the reader's pages read. It is made once for each newest workspace
 * edit (`createPlanCache`); a blocked plan, which the pages show the problems of instead, is
 * made again each time.
 *
 * The cache key is the newest workspace edit, because every write that changes what a release
 * would hold appends one: saves, imports, mark all ready, and undo all go through
 * `applyDraft`. The writes that append none cannot change a plan that is ready: deleting an
 * entity needs it archived, which a plan never holds; verifying an upload only turns an
 * `asset_unavailable` problem into none (a text or attachment that refers to a file that is not
 * verified blocks the plan); adding a hadith collection only fixes a passage that names a
 * missing one; and a role is never written by the app. Each of those can only unblock a plan,
 * and a blocked plan is never kept.
 */
export async function readPreview(
  source: PreviewSource,
  includeDrafts: boolean,
  now: () => string = () => new Date().toISOString(),
): Promise<Preview> {
  const key = (await source.newestEdit()) ?? 'none';
  return previews(includeDrafts, key, async () => {
    const plan = await planRelease(source.repos, undefined, { includeDrafts });
    const updatedAt = now();
    if (plan.status === 'blocked') {
      return { status: 'blocked', includeDrafts, updatedAt, check: checkOfPlan(plan) };
    }
    const roles = new Map<string, RoleRecord>(
      (await source.repos.roles.list({ includeArchived: true })).map((role) => [
        role.key,
        { label: role.label, timingProperty: roleTimingPropertySchema.parse(role.timing_property) },
      ]),
    );
    return {
      status: 'ready',
      includeDrafts,
      updatedAt,
      repos: createPreviewRepos(plan, { roles, files: source.files }),
    };
  });
}
