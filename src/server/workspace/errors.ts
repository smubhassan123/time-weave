import 'server-only';

import type { RecordType } from '@/shared/model';

/**
 * Why an edit was not written:
 * - `invalid`: the edit itself is wrong (a reference that does not exist or is archived, a
 *   participation's entity, event, or role changed, one record changed twice).
 * - `not_found`: the record an operation (or an undo) works on does not exist.
 * - `refused`: the workspace's rules say no (an archived item is not edited, archiving would
 *   leave something pointing at the item, a later edit changed what an undo would restore).
 * - `conflict`: an id or slug is already taken.
 */
export type WorkspaceEditErrorKind = 'invalid' | 'not_found' | 'refused' | 'conflict';

/** One thing that stopped an edit. `type` is the kind of record, `role`, `asset`, `release`, or `edit` for the whole. */
export interface Problem {
  readonly type: RecordType | 'role' | 'asset' | 'release' | 'edit';
  readonly id: string;
  readonly reason: string;
}

/**
 * The one error the workspace edit service throws for a refusal. Nothing was written. It lists
 * every problem found, not only the first, so the author can fix them together. Database
 * failures are not wrapped: they surface as `RepoError`.
 */
export class WorkspaceEditError extends Error {
  override readonly name = 'WorkspaceEditError';
  readonly kind: WorkspaceEditErrorKind;
  readonly problems: readonly Problem[];

  constructor(kind: WorkspaceEditErrorKind, problems: readonly Problem[]) {
    const list = problems.map((problem) => `${problem.type} ${problem.id}: ${problem.reason}`);
    super(`Edit ${kind}: ${list.join('; ')}`);
    this.kind = kind;
    this.problems = problems;
  }
}
