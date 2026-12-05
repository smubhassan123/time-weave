/**
 * Pure decisions for `npm run backup` (scripts/backup.mjs, plan 13.1; M48): the folder a backup
 * goes in, the three database dumps it takes, and which Storage keys may become files. No I/O
 * here, so it is unit-tested.
 */

/** Where backups are written, one folder each (git ignores it). */
export const BACKUPS_DIRECTORY = 'backups';

/** The three database dumps, in the order a restore applies them (docs/operations.md). */
export const DUMP_FILES = { roles: 'roles.sql', schema: 'schema.sql', data: 'data.sql' };

/** The file in a backup folder that says what it holds. */
export const MANIFEST_FILE = 'manifest.json';

/** The folder holding the Storage objects, inside a backup folder. */
export const ATTACHMENTS_DIRECTORY = 'attachments';

/** `20261205T130000Z`: the UTC time of the backup as a folder name that sorts by time. */
export function backupFolderName(now) {
  return new Date(now)
    .toISOString()
    .replace(/\.\d+Z$/u, 'Z')
    .replaceAll(/[-:]/gu, '');
}

/**
 * The `supabase db dump` runs for a database URL. The data dump holds only the app's own schema
 * and the login accounts (`public`, `auth`): Storage's own tables describe files that a restored
 * stack does not hold, and the objects themselves are downloaded separately.
 */
export function dumpPlan(databaseUrl) {
  const target = `--remote=${databaseUrl}`;
  return [
    { file: DUMP_FILES.roles, args: ['db', 'dump', target, '--role-only'] },
    { file: DUMP_FILES.schema, args: ['db', 'dump', target] },
    {
      file: DUMP_FILES.data,
      args: ['db', 'dump', target, '--data-only', '--use-copy', '--schema', 'public,auth'],
    },
  ];
}

/** `host:port` of a database URL, to say where a dump comes from without printing its password. */
export function describeDatabase(databaseUrl) {
  try {
    return new URL(databaseUrl).host;
  } catch {
    return 'the database';
  }
}

/**
 * The relative path an object is written to, or `null` for a key that must not become a file:
 * empty, absolute, or climbing out of the folder. Keys come from ids and hashes (ADR 0002), so a
 * refused key means the bucket holds something this app never wrote.
 */
export function objectPath(key) {
  const parts = key.split('/');
  const safe =
    key !== '' &&
    parts.every((part) => part !== '' && part !== '.' && part !== '..') &&
    !key.includes('\\');
  return safe ? `${ATTACHMENTS_DIRECTORY}/${key}` : null;
}

/**
 * The content type to upload an object with. Only the graph artifacts are JSON; an attachment's
 * own media type lives in its `assets` row, which is what the app serves it with.
 */
export function objectContentType(key) {
  return key.endsWith('.json') ? 'application/json' : 'application/octet-stream';
}

/**
 * The bucket key of a file inside a backup folder, given its path relative to that folder, or
 * `null` for a file that is not a Storage object (the dumps and the manifest) or has an unsafe
 * path. The inverse of `objectPath`.
 */
export function keyOfObjectPath(path) {
  const prefix = `${ATTACHMENTS_DIRECTORY}/`;
  if (!path.startsWith(prefix)) {
    return null;
  }
  const key = path.slice(prefix.length);
  return objectPath(key) === null ? null : key;
}
