/**
 * Pure decisions for `npm run cleanup` (scripts/cleanup.mjs, plan 13.1, 13.3; M46, M48): which
 * uploads and which old releases may be deleted, and what the command line asked for. No I/O
 * here, so it is unit-tested.
 *
 * The script removes temporary uploads: files that were started but never verified (still
 * `pending`, or `rejected`), kept under a `tmp/` key, and older than the retention period. A
 * verified file is never selected, whether or not anything attaches it, and neither is any file
 * an event revision attaches or a text or release refers to. With `--prune-releases` it also
 * removes old releases (`selectPrunableReleases`).
 */

/** The private Storage bucket (`ATTACHMENTS_BUCKET` in src/server/repo/storage.ts; a test keeps them equal). */
export const ATTACHMENTS_BUCKET = 'attachments';

/** The prefix of an unverified upload's key (`tmpKey` in src/server/repo/attachments.ts). */
export const TEMPORARY_PREFIX = 'tmp/';

/** How long an unattached temporary upload is kept: long enough to finish a slow upload and retry. */
export const DEFAULT_RETENTION_DAYS = 7;

/** Release retention (ADR 0001): every release of the last 24 months, and in any case the 20 most recent. */
export const DEFAULT_KEEP_MONTHS = 24;
export const DEFAULT_KEEP_RECENT = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

const WHOLE_NUMBER = /^\d+$/u;

/**
 * Reads the command line: `--apply` deletes (the default is a dry run), `--older-than-days N`
 * changes the upload retention, `--prune-releases` adds old releases to the run, and
 * `--keep-months N` and `--keep-recent N` change their retention (they need `--prune-releases`).
 * Anything else is an error, so a typo never deletes more than it says.
 *
 * Returns `{ apply, olderThanDays, pruneReleases, keepMonths, keepRecent }` or `{ error }`.
 */
export function parseCleanupArgs(argv) {
  const result = {
    apply: false,
    olderThanDays: DEFAULT_RETENTION_DAYS,
    pruneReleases: false,
    keepMonths: DEFAULT_KEEP_MONTHS,
    keepRecent: DEFAULT_KEEP_RECENT,
  };
  const numbered = {
    '--older-than-days': 'olderThanDays',
    '--keep-months': 'keepMonths',
    '--keep-recent': 'keepRecent',
  };
  const given = new Set();
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--apply') {
      result.apply = true;
    } else if (argument === '--prune-releases') {
      result.pruneReleases = true;
    } else if (Object.hasOwn(numbered, argument)) {
      const value = argv[index + 1];
      if (value === undefined || !WHOLE_NUMBER.test(value)) {
        return { error: `${argument} needs a whole number.` };
      }
      result[numbered[argument]] = Number(value);
      given.add(argument);
      index += 1;
    } else {
      return {
        error: `Unknown option "${argument}". Use --apply, --older-than-days N, --prune-releases, --keep-months N or --keep-recent N.`,
      };
    }
  }
  if (!result.pruneReleases && (given.has('--keep-months') || given.has('--keep-recent'))) {
    return { error: '--keep-months and --keep-recent need --prune-releases.' };
  }
  return result;
}

/**
 * The uploads to delete.
 *
 * - `assets`: rows of `assets` (`id`, `status`, `storage_key`, `created_at`).
 * - `referenced`: the ids of assets anything refers to: an `event_assets` row of any revision,
 *   the `body_refs.assets` of any event revision or the `about_refs.assets` of any entity revision (which includes every revision a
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

/** The moment `months` calendar months before `now` (milliseconds since the epoch), in UTC. */
function monthsBefore(now, months) {
  const moment = new Date(now);
  moment.setUTCMonth(moment.getUTCMonth() - months);
  return moment.getTime();
}

/**
 * The releases that may be pruned (ADR 0001, "Release retention"). `releases` are rows of
 * `releases` (`id`, `number`, `created_at`, `published_at`), and `currentReleaseId` is the one
 * `site_state` points at. A release is NEVER selected when it is
 *
 * - the live release,
 * - published inside the window (the last `keepMonths` calendar months before `now`), or
 * - one of the `keepRecent` most recent published releases, by number.
 *
 * Every other published release is selected, oldest first. A candidate that never published
 * (`published_at` null, so no number: the leftover of a publish that failed after writing it)
 * is selected only once it is older than the window, by when it was made, so one a publish is
 * still building is never touched; it counts toward neither of the other two rules.
 */
export function selectPrunableReleases({
  releases,
  currentReleaseId,
  now,
  keepMonths = DEFAULT_KEEP_MONTHS,
  keepRecent = DEFAULT_KEEP_RECENT,
}) {
  const cutoff = monthsBefore(now, keepMonths);
  const published = releases.filter((release) => release.published_at !== null);
  const recent = new Set(
    [...published]
      .sort((a, b) => b.number - a.number)
      .slice(0, keepRecent)
      .map((release) => release.id),
  );
  return releases
    .filter((release) => {
      if (release.id === currentReleaseId || recent.has(release.id)) {
        return false;
      }
      const when = new Date(release.published_at ?? release.created_at).getTime();
      return when < cutoff;
    })
    .sort((a, b) => (a.number ?? 0) - (b.number ?? 0) || a.created_at.localeCompare(b.created_at));
}

/** One line of the report for a release. */
export function describeRelease(release) {
  return release.published_at === null
    ? `candidate ${release.id}  made ${release.created_at}  (never published)`
    : `release ${String(release.number)}  published ${release.published_at}`;
}
