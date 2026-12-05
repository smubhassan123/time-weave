import { z } from 'zod';

import { authorAssetDeps, readDrawing } from '@/server/author';
import { authorRoute } from '@/server/http';
import { idSchema } from '@/shared/model';

/** `GET /author/assets/{id}/drawing`: the strokes of a drawing, so "Edit drawing" can reopen it. */
export const GET = authorRoute({ params: z.strictObject({ id: idSchema }) }, ({ author, params }) =>
  readDrawing(authorAssetDeps(author.db), params.id),
);
