/**
 * Pure decisions for `npm run cleanup` (scripts/cleanup.mjs, plan 13.1, M46): which uploads may
 * be deleted, and what the command line asked for. No I/O here, so it is unit-tested.
 *
 * The script removes temporary uploads: files that were started but never verified (still
 * `pending`, or `rejected`), kept under a `tmp/` key, and older than the retention period. A
 * verified file is never selected, whether or not anything attaches it, and neither is any file
 * an event revision attaches or a text or release refers to.
 */

/** The private Storage bucket (`ATTACHMENTS_BUCKET` in src/server/repo/storage.ts; a test keeps them equal). */
export const ATTACHMENTS_BUCKET = 'attachments';

/** The prefix of an unverified upload's key (`tmpKey` in src/server/repo/attachments.ts). */
export const TEMPORARY_PREFIX = 'tmp/';

/** How long an unattached temporary upload is kept: long enough to finish a slow upload and retry. */
export const DEFAULT_RETENTION_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reads the command line: `--apply` deletes (the default is a dry run), `--older-than-days N`
 * changes the retention. Anything else is an error, so a typo never deletes more than it says.
 *
 * Returns `{ apply, olderThanDays }` or `{ error }`.
 */
export function parseCleanupArgs(argv) {
  let apply = false;
  let olderThanDays = DEFAULT_RETENTION_DAYS;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--apply') {
      apply = true;
    } else if (argument === '--older-than-days') {
      const value = argv[index + 1];
      if (value === undefined || !/^\d+$/u.test(value)) {
        return { error: '--older-than-days needs a whole number of days.' };
      }
      olderThanDays = Number(value);
      index += 1;
    } else {
      return { error: `Unknown option "${argument}". Use --apply or --older-than-days N.` };
    }
  }
  return { apply, olderThanDays };
}

/**
 * The uploads to delete.
 *
 * - `assets`: rows of `assets` (`id`, `status`, `storage_key`, `created_at`).
 * - `referenced`: the ids of assets anything refers to: an `event_assets` row of any revision,
 *   the `body_refs.assets` of any event or entity revision (which includes every revision a
 *   release pins), or a release.
 * - `now`: the time, in milliseconds since the epoch; a retention of N days keeps everything
 *   newer than N days.
 */
export function selectCleanup({ assets, referenced, now, olderThanDays }) {
  const cutoff = now - olderThanDays * DAY_MS;
  return assets.filter(
    (asset) =>
      asset.status !== 'verified' &&
      asset.storage_key.startsWith(TEMPORARY_PREFIX) &&
      !referenced.has(asset.id) &&
      new Date(asset.created_at).getTime() < cutoff,
  );
}

/** One line of the report for a file. */
export function describeUpload(asset) {
  return `${asset.id}  ${asset.status.padEnd(8)}  ${asset.created_at}  ${String(asset.byte_size)} bytes`;
}
