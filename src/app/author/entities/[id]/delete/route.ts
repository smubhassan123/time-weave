import { z } from 'zod';

import { deleteAuthorEntity } from '@/server/author';
import { authorRoute } from '@/server/http';
import { idSchema } from '@/shared/model';

/**
 * Deletes an archived entity and its lifespan event for good, and answers with the workspace
 * check. It cannot be undone; it is refused while the entity is not archived, a kept release
 * holds it, or another item's history refers to it.
 * A POST, because a `DELETE` of `/author/entities/{id}` would be the page's own address.
 */
export const POST = authorRoute(
  { params: z.strictObject({ id: idSchema }) },
  ({ author, params }) => deleteAuthorEntity(author.db, params.id),
);
