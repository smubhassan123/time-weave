export const ATTACHMENTS_BUCKET: string;
export const TEMPORARY_PREFIX: string;
export const DEFAULT_RETENTION_DAYS: number;

export interface CleanupAsset {
  id: string;
  status: string;
  storage_key: string;
  created_at: string;
  byte_size?: number;
}

export function parseCleanupArgs(
  argv: readonly string[],
): { apply: boolean; olderThanDays: number } | { error: string };

export function selectCleanup<T extends CleanupAsset>(input: {
  assets: readonly T[];
  referenced: ReadonlySet<string>;
  now: number;
  olderThanDays: number;
}): T[];

export function describeUpload(asset: CleanupAsset): string;
