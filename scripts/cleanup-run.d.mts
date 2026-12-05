import type { CleanupArgs, CleanupAsset, CleanupRelease } from './cleanup-policy.mjs';

export function runCleanup(
  db: unknown,
  args: CleanupArgs,
  io: { now: number; log: (message: string) => void; warn: (message: string) => void },
): Promise<{
  doomed: CleanupAsset[];
  removed: number;
  releases?: { doomed: CleanupRelease[]; removed: number };
}>;
