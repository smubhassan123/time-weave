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

export const DEFAULT_KEEP_MONTHS: number;
export const DEFAULT_KEEP_RECENT: number;

export interface CleanupArgs {
  apply: boolean;
  olderThanDays: number;
  pruneReleases: boolean;
  keepMonths: number;
  keepRecent: number;
}

export function parseCleanupArgs(argv: readonly string[]): CleanupArgs | { error: string };

export interface CleanupRelease {
  id: string;
  number: number | null;
  created_at: string;
  published_at: string | null;
}

export function selectPrunableReleases<T extends CleanupRelease>(input: {
  releases: readonly T[];
  currentReleaseId: string | null;
  now: number;
  keepMonths?: number;
  keepRecent?: number;
}): T[];

export function describeRelease(release: CleanupRelease): string;

export function selectCleanup<T extends CleanupAsset>(input: {
  assets: readonly T[];
  referenced: ReadonlySet<string>;
  now: number;
  olderThanDays: number;
}): T[];

export function describeUpload(asset: CleanupAsset): string;
