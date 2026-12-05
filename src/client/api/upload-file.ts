import { MAX_UPLOAD_BYTES, UPLOAD_MEDIA_TYPES } from '@/shared/model';
import type { AssetSummary, UploadMediaType } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { ApiResult } from './api-fetch';
import { authorApi } from './author-api';

const text = strings.richTextEditor.media;

const failure = (code: 'unprocessable' | 'network', message: string): ApiResult<never> => ({
  ok: false,
  error: { code, message, details: [] },
});

/** The upload type of a file the browser names, or `null` when the app takes no such file. */
export function uploadMediaTypeOf(file: Pick<File, 'type'>): UploadMediaType | null {
  return UPLOAD_MEDIA_TYPES.find((type) => type === file.type) ?? null;
}

async function sha256Of(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Sends the bytes to the address the server signed for them. */
async function putFile(url: string, file: File, mediaType: UploadMediaType): Promise<boolean> {
  try {
    const response = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': mediaType },
      body: file,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Uploads a file (plan 13.1): the server makes the asset and a signed address for it, the
 * browser sends the file there directly (a file never passes through the app, so no request size
 * limit applies), and the server then checks what arrived. The answer is the verified asset; a
 * file that fails any step is an error the author can read, and nothing is attached.
 */
export async function uploadFile(file: File): Promise<ApiResult<AssetSummary>> {
  const mediaType = uploadMediaTypeOf(file);
  if (mediaType === null) {
    return failure('unprocessable', text.unsupported);
  }
  if (file.size < 1 || file.size > MAX_UPLOAD_BYTES) {
    return failure('unprocessable', text.tooLarge);
  }
  const ticket = await authorApi.startUpload({
    mediaType,
    byteSize: file.size,
    sha256: await sha256Of(await file.arrayBuffer()),
    filename: file.name.trim() === '' ? 'file' : file.name.slice(0, 255),
  });
  if (!ticket.ok) {
    return ticket;
  }
  if (!(await putFile(ticket.data.uploadUrl, file, mediaType))) {
    return failure('network', strings.api.errors.network);
  }
  const verified = await authorApi.verifyUpload(ticket.data.assetId);
  return verified.ok ? { ok: true, data: verified.data.asset } : verified;
}
