import { saveAuthorEdit } from '@/server/author';
import { authorRoute } from '@/server/http';
import { workspaceEditSchema } from '@/shared/model';

/** Saves a batch of changes; answers with the saved edit and the workspace check (plan 9.5). */
export const POST = authorRoute({ body: workspaceEditSchema }, ({ author, body }) =>
  saveAuthorEdit(author.db, body),
);
