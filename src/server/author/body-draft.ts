import 'server-only';

import type { Repositories } from '@/server/repo';
import { storyDraftSchema } from '@/shared/model';
import type { StoryDraft } from '@/shared/model';

/** What reading a working copy needs from the repositories. */
export interface BodyDraftRepos {
  readonly workingCopies: Pick<Repositories['workingCopies'], 'get'>;
}

/**
 * The story the editor last kept for a record, to restore it (plan 7.9, "Saving and undo").
 * Writing a version deletes the working copy, so one that exists is newer than the version. A
 * copy started from another revision, or one that no longer reads as a story, is not offered.
 */
export async function loadBodyDraft(
  repos: BodyDraftRepos,
  targetType: 'entity' | 'event',
  id: string,
  revision: number,
): Promise<StoryDraft | null> {
  const copy = await repos.workingCopies.get(targetType, id, 'body');
  if (copy === null) {
    return null;
  }
  const draft = storyDraftSchema.safeParse({
    schemaVersion: copy.schema_version,
    doc: copy.doc,
    baseRevision: copy.base_revision,
  });
  return draft.success && draft.data.baseRevision === revision ? draft.data : null;
}
