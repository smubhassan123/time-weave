import 'server-only';

import { serviceRoleClient } from '@/server/supabase/service-role-client';

import type { Db } from './db';
import { ATTACHMENTS_BUCKET, storageFailure } from './storage';

/**
 * The files of assets in the private `attachments` bucket (plan 13.1). Like the artifact
 * repository it is given the service-role client, which is the only thing Storage accepts
 * (ADR 0004). Keys come from asset ids, never from file names: `tmp/{id}` while unverified,
 * `assets/{id}` once verified.
 */

/** The key of an unverified upload. */
export const tmpKey = (assetId: string): string => `tmp/${assetId}`;

/** The key of a verified file. */
export const assetKey = (assetId: string): string => `assets/${assetId}`;

/** Storage answers a missing object with 400 or 404 and "Object not found". */
const isMissing = (error: { message: string }): boolean => /not found/iu.test(error.message);

export function createAttachmentRepo(db: Db) {
  const bucket = () => db.storage.from(ATTACHMENTS_BUCKET);
  return {
    /** A signed URL the browser sends the file to (a `PUT` of the bytes), good for two hours. */
    async createUploadUrl(key: string): Promise<string> {
      const { data, error } = await bucket().createSignedUploadUrl(key);
      if (error !== null) {
        throw storageFailure('createUploadUrl', key, error);
      }
      return data.signedUrl;
    },

    /** The bytes of an object, or `null` when there is no such object (an upload that never arrived). */
    async download(key: string): Promise<Uint8Array | null> {
      const { data, error } = await bucket().download(key);
      if (error !== null) {
        if (isMissing(error)) {
          return null;
        }
        throw storageFailure('download', key, error);
      }
      return new Uint8Array(await data.arrayBuffer());
    },

    /** Whether the bucket holds an object under this key (the restore check asks it of every file a release holds). */
    async exists(key: string): Promise<boolean> {
      const { data, error } = await bucket().exists(key);
      if (error !== null) {
        throw storageFailure('exists', key, error);
      }
      return data;
    },

    /** Writes an object that is not there yet (a drawing's SVG, made by the server). */
    async put(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
      const { error } = await bucket().upload(key, bytes, { contentType, upsert: false });
      if (error !== null) {
        throw storageFailure('put', key, error);
      }
    },

    async move(from: string, to: string): Promise<void> {
      const { error } = await bucket().move(from, to);
      if (error !== null) {
        throw storageFailure('move', `${from} to ${to}`, error);
      }
    },
  };
}

export type AttachmentRepo = ReturnType<typeof createAttachmentRepo>;

/** The attachment repository over the service-role client, for a caller that holds none. */
export function createServiceRoleAttachmentRepo(): AttachmentRepo {
  return createAttachmentRepo(serviceRoleClient());
}
