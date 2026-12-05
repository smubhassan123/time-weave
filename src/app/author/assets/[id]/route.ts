import { z } from 'zod';

import { authorAssetDeps, readAssetFile } from '@/server/author';
import { authorRoute, fileResponse } from '@/server/http';
import { idSchema } from '@/shared/model';

/**
 * `GET /author/assets/{id}`: the file of a verified asset, for the editor's preview (the bucket
 * is private, so the author's own pages read it through here). Only the author can ask.
 */
export const GET = authorRoute(
  { params: z.strictObject({ id: idSchema }) },
  async ({ author, params }) => {
    const { bytes, mediaType } = await readAssetFile(authorAssetDeps(author.db), params.id);
    return fileResponse(bytes, mediaType, 'noStore');
  },
);
