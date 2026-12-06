import { z } from 'zod';

import { deleteAuthorEntity } from '@/server/author';
import { authorRoute } from '@/server/http';
import { idSchema } from '@/shared/model';

/**
 * Deletes an entity and its lifespan event for good, and answers with the workspace check. It
 * cannot be undone, and is refused with each reason while anything still depends on the entity.
 * A POST, because a `DELETE` of `/author/entities/{id}` would be the page's own address.
 */
export const POST = authorRoute(
  { params: z.strictObject({ id: idSchema }) },
  ({ author, params }) => deleteAuthorEntity(author.db, params.id),
);
