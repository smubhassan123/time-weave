import { authorAssetDeps, saveDrawing } from '@/server/author';
import { authorRoute } from '@/server/http';
import { drawingRequestSchema } from '@/shared/model';

/**
 * `POST /author/drawings`: saves a drawing as an SVG asset, which the server builds from the
 * strokes and verifies like any upload. Editing a drawing saves another one (assets never change).
 */
export const POST = authorRoute({ body: drawingRequestSchema }, ({ author, body }) =>
  saveDrawing(authorAssetDeps(author.db), body.drawing),
);
