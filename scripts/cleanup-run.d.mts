import type { CleanupAsset } from './cleanup-policy.mjs';

export function runCleanup(
  db: unknown,
  args: { apply: boolean; olderThanDays: number },
  io: { now: number; log: (message: string) => void; warn: (message: string) => void },
): Promise<{ doomed: CleanupAsset[]; removed: number }>;
