import { authorAssetDeps, startUpload } from '@/server/author';
import { authorRoute } from '@/server/http';
import { uploadRequestSchema } from '@/shared/model';

/**
 * `POST /author/assets`: starts an upload (plan 13.1). It makes the pending asset and answers
 * with a signed address for the temporary key, which the browser sends the file to directly (a
 * file never passes through this app, so Vercel's request size limit does not apply).
 */
export const POST = authorRoute({ body: uploadRequestSchema }, ({ author, body }) =>
  startUpload(authorAssetDeps(author.db), body),
);
