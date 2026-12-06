import 'server-only';

/**
 * The workspace edit service (M20, plan 7.3, 7.4, 7.7): saving a batch of edits as immutable
 * versions plus one `workspace_edits` record, undoing an edit, readiness flags, and archiving
 * with redirects, and deleting an entity for good. It reads through the repositories, plans every write in memory, and writes
 * the whole plan in one transaction (`workspaceEdits.apply`). It never touches releases.
 */
export { WorkspaceEditError } from './errors';
export type { Problem, WorkspaceEditErrorKind } from './errors';
export type { DeleteDeps, DeleteRepos, WorkspaceDeps, WorkspaceRepos } from './deps';
export { deleteEntity } from './delete-entity';
export type { EditResult } from './draft';
export { saveEdit } from './save';
export { undoEdit } from './undo';
