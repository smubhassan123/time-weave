import 'server-only';

import { randomUUID } from 'node:crypto';

import { AppError } from '@/server/http';
import { sha256Hex } from '@/server/helpers/sha256-hex';
import { sniffMediaType } from '@/server/helpers/sniff-media-type';
import { createRepositories, createServiceRoleAttachmentRepo } from '@/server/repo';
import type { AssetRepo, AssetRow, AttachmentRepo } from '@/server/repo';
import { assetKey, tmpKey } from '@/server/repo/attachments';
import type { SessionClient } from '@/server/supabase/session-client';
import { drawingOfSvg, drawingToSvg } from '@/shared/authoring';
import { DRAWING_MEDIA_TYPE, assetSummarySchema } from '@/shared/model';
import type {
  AssetResponse,
  AssetSummary,
  Drawing,
  DrawingResponse,
  UploadRequest,
  UploadTicket,
} from '@/shared/model';

/**
 * Attachments for the author (plan 13.1, ADR 0004): the records come from the session-bound
 * repositories, the files from the service-role Storage client, because the bucket has no policy
 * for the author's session. Object keys are built from the asset's id, never from a file name.
 *
 * An upload takes three steps. `startUpload` makes the asset row (pending, key `tmp/{id}`) and a
 * signed URL the browser sends the bytes to. `verifyUpload` downloads them, checks the size, the
 * type (by the file's own first bytes), and the SHA-256 the browser said, and only then moves
 * the file to `assets/{id}` and marks it verified. Until then the asset cannot be attached, and
 * a file that fails is rejected, never kept.
 */

export interface AssetDeps {
  readonly assets: Pick<AssetRepo, 'get' | 'insertPending' | 'markVerified' | 'markRejected'>;
  readonly files: Pick<AttachmentRepo, 'createUploadUrl' | 'download' | 'put' | 'move'>;
}

/** The asset as the editor knows it: what it is, never where it is kept. */
export function summaryOf(asset: AssetRow): AssetSummary {
  return assetSummarySchema.parse({
    id: asset.id,
    mediaType: asset.media_type,
    byteSize: asset.byte_size,
    filename: asset.original_filename,
    status: asset.status,
  });
}

/** The asset the request names, or a 404. */
async function existing(deps: AssetDeps, id: string): Promise<AssetRow> {
  const asset = await deps.assets.get(id);
  if (asset === null) {
    throw new AppError('not_found', 'That file does not exist.');
  }
  return asset;
}

/** Step one: the asset row and the address the browser sends the file to. */
export async function startUpload(deps: AssetDeps, request: UploadRequest): Promise<UploadTicket> {
  const id = randomUUID();
  const key = tmpKey(id);
  await deps.assets.insertPending({
    id,
    content_hash: request.sha256,
    storage_key: key,
    media_type: request.mediaType,
    byte_size: request.byteSize,
    original_filename: request.filename,
  });
  return { assetId: id, uploadUrl: await deps.files.createUploadUrl(key) };
}

/** What is wrong with the bytes that arrived, or `null` when they are what was declared. */
function problemWith(asset: AssetRow, bytes: Uint8Array, hash: string): string | null {
  if (bytes.length !== asset.byte_size) {
    return `The file is ${String(bytes.length)} bytes, not the ${String(asset.byte_size)} it was said to be.`;
  }
  if (sniffMediaType(bytes) !== asset.media_type) {
    return `The file is not a ${asset.media_type}.`;
  }
  if (hash !== asset.content_hash) {
    return 'The file changed on its way here: its checksum is not the one it was sent with.';
  }
  return null;
}

/**
 * Step two: checks the file that arrived and makes it the asset. Verifying a verified asset
 * answers with it as it is, so a retried request is harmless.
 */
export async function verifyUpload(deps: AssetDeps, id: string): Promise<AssetResponse> {
  const asset = await existing(deps, id);
  if (asset.status === 'verified') {
    return { asset: summaryOf(asset) };
  }
  if (asset.status === 'rejected') {
    throw new AppError('unprocessable', 'That upload was rejected. Upload the file again.');
  }
  const bytes = await deps.files.download(asset.storage_key);
  if (bytes === null) {
    throw new AppError('unprocessable', 'The file has not arrived yet.');
  }
  const hash = sha256Hex(bytes);
  const problem = problemWith(asset, bytes, hash);
  if (problem !== null) {
    await deps.assets.markRejected(id);
    throw new AppError('unprocessable', problem);
  }
  const key = assetKey(id);
  await deps.files.move(asset.storage_key, key);
  const verified = await deps.assets.markVerified(id, { content_hash: hash, storage_key: key });
  return { asset: summaryOf(verified) };
}

/**
 * A drawing becomes an SVG asset the server builds itself from the strokes, and goes through
 * the same verification as any upload. It is a new asset: a saved asset never changes, so
 * editing a drawing saves another one.
 */
export async function saveDrawing(deps: AssetDeps, drawing: Drawing): Promise<AssetResponse> {
  const bytes = new TextEncoder().encode(drawingToSvg(drawing));
  const id = randomUUID();
  const key = tmpKey(id);
  await deps.assets.insertPending({
    id,
    content_hash: sha256Hex(bytes),
    storage_key: key,
    media_type: DRAWING_MEDIA_TYPE,
    byte_size: bytes.length,
    original_filename: 'drawing.svg',
  });
  await deps.files.put(key, bytes, DRAWING_MEDIA_TYPE);
  return verifyUpload(deps, id);
}

/** A verified file's bytes and type, for the editor's preview. */
export async function readAssetFile(
  deps: AssetDeps,
  id: string,
): Promise<{ readonly bytes: Uint8Array; readonly mediaType: string }> {
  const asset = await existing(deps, id);
  const bytes = asset.status === 'verified' ? await deps.files.download(asset.storage_key) : null;
  if (bytes === null) {
    throw new AppError('not_found', 'That file is not available.');
  }
  return { bytes, mediaType: asset.media_type };
}

/** The strokes of a drawing, to edit it; a file that is not one of the app's drawings has none. */
export async function readDrawing(deps: AssetDeps, id: string): Promise<DrawingResponse> {
  const { bytes, mediaType } = await readAssetFile(deps, id);
  const drawing =
    mediaType === DRAWING_MEDIA_TYPE ? drawingOfSvg(new TextDecoder().decode(bytes)) : null;
  if (drawing === null) {
    throw new AppError('unprocessable', 'That file is not a drawing made here.');
  }
  return { drawing };
}

/** What the author routes call: the author's own repositories and the service-role files. */
export function authorAssetDeps(db: SessionClient): AssetDeps {
  return { assets: createRepositories(db).assets, files: createServiceRoleAttachmentRepo() };
}
