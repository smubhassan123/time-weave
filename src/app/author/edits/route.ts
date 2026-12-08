import { saveAuthorEdit } from '@/server/author';
import { authorRoute } from '@/server/http';
import { editQuerySchema, workspaceEditSchema } from '@/shared/model';

/**
 * Saves a batch of changes; answers with the saved edit and the workspace check (plan 9.5). With
 * an event named in the query, it also answers with what the rules solve that event to, from the
 * same plan as the check.
 */
export const POST = authorRoute(
  { query: editQuerySchema, body: workspaceEditSchema },
  ({ author, query, body, timer }) => saveAuthorEdit(author.db, body, query, timer),
);
