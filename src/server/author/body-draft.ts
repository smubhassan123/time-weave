import 'server-only';

import type { Repositories } from '@/server/repo';
import { accountDraftSchema, storyDraftSchema } from '@/shared/model';
import type { AccountDraft, StoryDraft } from '@/shared/model';

/** What reading a working copy needs from the repositories. */
export interface BodyDraftRepos {
  readonly workingCopies: Pick<Repositories['workingCopies'], 'get'>;
}

/**
 * The text the editor last kept for a field of a record, to restore it (plan 7.9, "Saving and
 * undo"). Writing a version deletes the working copy, so one that exists is newer than the
 * version. A copy started from another revision, or one that no longer reads as the field's
 * text, is not offered.
 */
async function loadDraft<T extends { baseRevision: number | null }>(
  repos: BodyDraftRepos,
  schema: { safeParse: (value: unknown) => { success: true; data: T } | { success: false } },
  target: {
    type: 'entity' | 'event' | 'participation' | 'reading_path_item' | 'passage';
    field: 'body' | 'narrative' | 'about' | 'note';
  },
  id: string,
  revision: number,
): Promise<T | null> {
  const copy = await repos.workingCopies.get(target.type, id, target.field);
  if (copy === null) {
    return null;
  }
  const draft = schema.safeParse({
    schemaVersion: copy.schema_version,
    doc: copy.doc,
    baseRevision: copy.base_revision,
  });
  return draft.success && draft.data.baseRevision === revision ? draft.data : null;
}

/** The story an event was last left with. */
export function loadBodyDraft(
  repos: BodyDraftRepos,
  id: string,
  revision: number,
): Promise<StoryDraft | null> {
  return loadDraft(repos, storyDraftSchema, { type: 'event', field: 'body' }, id, revision);
}

/** The About a person (or polity, or group) was last left with. */
export function loadAboutDraft(
  repos: BodyDraftRepos,
  id: string,
  revision: number,
): Promise<StoryDraft | null> {
  return loadDraft(repos, storyDraftSchema, { type: 'entity', field: 'about' }, id, revision);
}

/** The account a participation was last left with (plan 7.9: the narrative of a part). */
export function loadNarrativeDraft(
  repos: BodyDraftRepos,
  id: string,
  revision: number,
): Promise<AccountDraft | null> {
  return loadDraft(
    repos,
    accountDraftSchema,
    { type: 'participation', field: 'narrative' },
    id,
    revision,
  );
}

/** The note a step of a reading path was last left with (plan 7.9: the path note). */
export function loadPathNoteDraft(
  repos: BodyDraftRepos,
  itemId: string,
  revision: number,
): Promise<AccountDraft | null> {
  return loadDraft(
    repos,
    accountDraftSchema,
    { type: 'reading_path_item', field: 'narrative' },
    itemId,
    revision,
  );
}

/** The note a passage was last left with (FU-188). */
export function loadPassageNoteDraft(
  repos: BodyDraftRepos,
  id: string,
  revision: number,
): Promise<AccountDraft | null> {
  return loadDraft(repos, accountDraftSchema, { type: 'passage', field: 'note' }, id, revision);
}
