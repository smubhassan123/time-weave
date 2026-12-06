import { z } from 'zod';

import { idSchema, nonBlankSchema } from './primitives';
import { imageClassificationSchema } from './rich-text';

/**
 * Attachments (plan 13.1): the shapes of an upload, of an asset as the editor shows it, of an
 * attachment of an event, and of a drawing. An uploaded file is an image or a PDF; SVG is only
 * ever made by the drawing tool, from the stroke model below, never accepted as a file.
 */

export const UPLOAD_MEDIA_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;
export type UploadMediaType = (typeof UPLOAD_MEDIA_TYPES)[number];

/** The media type of a drawing, which the server builds itself. */
export const DRAWING_MEDIA_TYPE = 'image/svg+xml';

/** The largest file the app accepts, under Supabase Storage's project-wide limit (50 MB on the free plan). */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const isImageMediaType = (mediaType: string): boolean => mediaType.startsWith('image/');

/** `POST /author/assets`: what the browser says it is about to upload. */
export const uploadRequestSchema = z.strictObject({
  mediaType: z.enum(UPLOAD_MEDIA_TYPES),
  byteSize: z.int().min(1).max(MAX_UPLOAD_BYTES),
  /** The file's SHA-256, computed in the browser: verification checks the upload against it. */
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  /** For display only: it is stored as `original_filename` and never makes a key. */
  filename: nonBlankSchema.pipe(z.string().max(255)),
});
export type UploadRequest = z.infer<typeof uploadRequestSchema>;

/** Where to send the file: a signed URL for the temporary key, made by the server. */
export const uploadTicketSchema = z.strictObject({
  assetId: idSchema,
  uploadUrl: z.url(),
});
export type UploadTicket = z.infer<typeof uploadTicketSchema>;

export const assetStatusSchema = z.enum(['pending', 'verified', 'rejected']);
export type AssetStatus = z.infer<typeof assetStatusSchema>;

/** An asset as the editor knows it. Its file is at `authorRoutes`' asset URL; it holds no key. */
export const assetSummarySchema = z.strictObject({
  id: idSchema,
  mediaType: z.string(),
  byteSize: z.int().min(0),
  filename: z.string().nullable(),
  status: assetStatusSchema,
});
export type AssetSummary = z.infer<typeof assetSummarySchema>;

export const assetResponseSchema = z.strictObject({ asset: assetSummarySchema });
export type AssetResponse = z.infer<typeof assetResponseSchema>;

/** One file attached to an event: its caption, what it shows, and its place in the media list. */
export const eventAssetSchema = z.strictObject({
  assetId: idSchema,
  caption: nonBlankSchema.nullable(),
  classification: imageClassificationSchema.nullable(),
  ordering: z.int().min(0),
});
export type EventAsset = z.infer<typeof eventAssetSchema>;

/** The attachments of an event: a file is attached once. */
export const eventAssetsSchema = z
  .array(eventAssetSchema)
  .refine((assets) => new Set(assets.map((asset) => asset.assetId)).size === assets.length, {
    error: 'A file is attached once',
  });

// Drawings -----------------------------------------------------------------------------------

/** The drawing canvas, in the units of its points. */
export const DRAWING_SIZE = { width: 800, height: 520 } as const;

/** The pen colors, named after the design's tokens (docs/design/README.md). */
export const DRAWING_COLORS = ['ink', 'rubric', 'blue', 'green', 'ochre'] as const;
export const drawingColorSchema = z.enum(DRAWING_COLORS);
export type DrawingColor = z.infer<typeof drawingColorSchema>;

const pointSchema = z.tuple([
  z.int().min(0).max(DRAWING_SIZE.width),
  z.int().min(0).max(DRAWING_SIZE.height),
]);

export const MAX_STROKES = 500;
export const MAX_POINTS_PER_STROKE = 2000;

/**
 * A freehand drawing: strokes of points on a fixed canvas. The server builds the SVG from this
 * and nothing else, so the file holds no script or outside reference by construction.
 */
export const drawingSchema = z.strictObject({
  strokes: z
    .array(
      z.strictObject({
        color: drawingColorSchema,
        points: z.array(pointSchema).min(1).max(MAX_POINTS_PER_STROKE),
      }),
    )
    .min(1)
    .max(MAX_STROKES),
});
export type Drawing = z.infer<typeof drawingSchema>;

/** `POST /author/drawings`: saves a drawing as a new asset. */
export const drawingRequestSchema = z.strictObject({ drawing: drawingSchema });
export type DrawingRequest = z.infer<typeof drawingRequestSchema>;

/** `GET /author/assets/{id}/drawing`: the strokes of a drawing, to edit it. */
export const drawingResponseSchema = z.strictObject({ drawing: drawingSchema });
export type DrawingResponse = z.infer<typeof drawingResponseSchema>;
