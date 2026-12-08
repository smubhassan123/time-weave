import { saveAuthorEditUnchecked } from '@/server/author';
import { authorRoute } from '@/server/http';
import { workspaceEditSchema } from '@/shared/model';

/**
 * Saves a batch of changes and answers with the saved edit and no check: the workspace screen's
 * Draft/Ready toggle, which reads a check when it refreshes. The save is the same as
 * `POST /author/edits` (same edit schema, same rules, one transaction).
 */
export const POST = authorRoute({ body: workspaceEditSchema }, ({ author, body, timer }) =>
  saveAuthorEditUnchecked(author.db, body, timer),
);
