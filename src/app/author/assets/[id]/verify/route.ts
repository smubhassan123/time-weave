import { z } from 'zod';

import { authorAssetDeps, verifyUpload } from '@/server/author';
import { authorRoute } from '@/server/http';
import { idSchema } from '@/shared/model';

/**
 * `POST /author/assets/{id}/verify`: checks the file that arrived at the temporary key (its
 * size, its type from its own bytes, and its checksum), then makes it the asset (plan 13.1). Until
 * this answers, the asset cannot be attached.
 */
export const POST = authorRoute(
  { params: z.strictObject({ id: idSchema }) },
  ({ author, params }) => verifyUpload(authorAssetDeps(author.db), params.id),
);
