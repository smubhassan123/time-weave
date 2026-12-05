// The Storage half of `npm run backup` (scripts/backup.mjs), given a Supabase client and a
// function that writes a file, so a test can give it fakes. It only reads from Storage.
import { objectContentType, objectPath } from './backup-policy.mjs';
import { ATTACHMENTS_BUCKET } from './cleanup-policy.mjs';

const PAGE = 1000;

/** Every object key under `prefix` of the bucket, folders followed (a folder entry has no id). */
export async function listObjectKeys(db, prefix = '') {
  const keys = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage
      .from(ATTACHMENTS_BUCKET)
      .list(prefix, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error !== null) {
      throw new Error(`listing ${prefix === '' ? 'the bucket' : prefix}: ${error.message}`);
    }
    for (const entry of data) {
      const key = `${prefix}${entry.name}`;
      if (entry.id === null) {
        keys.push(...(await listObjectKeys(db, `${key}/`)));
      } else {
        keys.push(key);
      }
    }
    if (data.length < PAGE) {
      return keys;
    }
  }
}

/**
 * Downloads every object of the private bucket. A download that fails stops the run: a backup
 * that silently lacks a file is worse than none. A key that cannot become a safe file name is
 * reported and skipped.
 */
export async function backupObjects(db, { writeObject, log, warn }) {
  const keys = await listObjectKeys(db);
  let bytes = 0;
  let count = 0;
  const skipped = [];
  for (const key of keys) {
    const path = objectPath(key);
    if (path === null) {
      warn(`  ${key}: not a key this app writes; skipped.`);
      skipped.push(key);
      continue;
    }
    const { data, error } = await db.storage.from(ATTACHMENTS_BUCKET).download(key);
    if (error !== null) {
      throw new Error(`downloading ${key}: ${error.message}`);
    }
    const content = new Uint8Array(await data.arrayBuffer());
    await writeObject(path, content);
    bytes += content.byteLength;
    count += 1;
  }
  log(`Downloaded ${String(count)} object(s), ${String(bytes)} bytes.`);
  return { count, bytes, skipped };
}

/**
 * Uploads backed-up objects into the bucket (`keys` are bucket keys, `readObject` returns a
 * file's bytes). An object that is already there is replaced with the same bytes, so a run can
 * be repeated. A failed upload stops the run.
 */
export async function restoreObjects(db, { keys, readObject, log }) {
  let bytes = 0;
  for (const key of keys) {
    const content = await readObject(key);
    const { error } = await db.storage
      .from(ATTACHMENTS_BUCKET)
      .upload(key, content, { contentType: objectContentType(key), upsert: true });
    if (error !== null) {
      throw new Error(`uploading ${key}: ${error.message}`);
    }
    bytes += content.byteLength;
  }
  log(`Uploaded ${String(keys.length)} object(s), ${String(bytes)} bytes.`);
  return { count: keys.length, bytes };
}
