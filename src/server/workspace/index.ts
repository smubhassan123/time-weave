import 'server-only';

/**
 * The workspace edit service (M20, plan 7.3, 7.4, 7.7): saving a batch of edits as immutable
 * versions plus one `workspace_edits` record, undoing an edit, readiness flags, archiving with
 * redirects, discarding changes back to the live release (M83), and deleting an entity for good.
 * It reads through the repositories, plans every write in memory, and writes the whole plan in
 * one transaction (`workspaceEdits.apply`). It reads the live release's pins but never writes a
 * release.
 */
export { WorkspaceEditError } from './errors';
export type { Problem, WorkspaceEditErrorKind } from './errors';
export { workspaceDepsOf } from './deps';
export type { DeleteDeps, WorkspaceDeps, WorkspaceRepos } from './deps';
export { deleteEntity } from './delete-entity';
export type { EditResult } from './draft';
export { previewDiscard, readReleasePin, unchangedSincePin } from './revert';
export { saveEdit } from './save';
export { undoEdit } from './undo';
