// The work of `npm run cleanup` (scripts/cleanup.mjs), given a Supabase client so a test can
// give it a fake one. A dry run only reads; deleting happens only when `apply` is true.
import { ATTACHMENTS_BUCKET, describeUpload, selectCleanup } from './cleanup-policy.mjs';

const PAGE = 1000;

/** The rows of a query, or an error carrying the database's own message. */
function rowsOf({ data, error }, what) {
  if (error !== null) {
    throw new Error(`${what}: ${error.message}`);
  }
  return data;
}

/** Every row of `assets` that was never verified, oldest first, a page at a time. */
async function unverifiedAssets(db) {
  const found = [];
  for (let from = 0; ; from += PAGE) {
    const page = rowsOf(
      await db
        .from('assets')
        .select('id, status, storage_key, created_at, byte_size')
        .neq('status', 'verified')
        .order('created_at')
        .order('id')
        .range(from, from + PAGE - 1),
      'reading assets',
    );
    found.push(...page);
    if (page.length < PAGE) {
      return found;
    }
  }
}

/**
 * The ids among `ids` that anything refers to: an `event_assets` row of any revision, or the
 * `body_refs.assets` of any event or entity revision. Release pins point at those revisions, so
 * a file a release holds is found here too.
 */
async function referencedAmong(db, ids) {
  const referenced = new Set();
  for (let from = 0; from < ids.length; from += 100) {
    const attached = rowsOf(
      await db
        .from('event_assets')
        .select('asset_id')
        .in('asset_id', ids.slice(from, from + 100)),
      'reading event_assets',
    );
    for (const row of attached) {
      referenced.add(row.asset_id);
    }
  }
  for (const id of ids) {
    for (const table of ['event_versions', 'entity_versions']) {
      const found = rowsOf(
        await db
          .from(table)
          .select('body_refs')
          .contains('body_refs', { assets: [id] })
          .limit(1),
        `reading ${table}`,
      );
      if (found.length > 0) {
        referenced.add(id);
      }
    }
  }
  return referenced;
}

/**
 * Finds the unverified uploads past the retention that nothing refers to, says what they are,
 * and, only with `apply`, deletes each file and then its row. Returns the uploads it selected and
 * how many it deleted.
 */
export async function runCleanup(db, { apply, olderThanDays }, { now, log, warn }) {
  const candidates = await unverifiedAssets(db);
  const referenced = await referencedAmong(
    db,
    candidates.map((asset) => asset.id),
  );
  const doomed = selectCleanup({ assets: candidates, referenced, now, olderThanDays });

  log(
    `${apply ? 'Deleting' : 'Would delete'} ${String(doomed.length)} unverified upload(s) older than ${String(olderThanDays)} day(s) (${String(candidates.length)} unverified in all).`,
  );
  for (const asset of doomed) {
    log(`  ${describeUpload(asset)}`);
  }
  if (!apply) {
    log('Dry run: nothing was deleted. Run with --apply to delete these.');
    return { doomed, removed: 0 };
  }

  let removed = 0;
  for (const asset of doomed) {
    // The file first: a row left without a file is cleaned up by the next run, while a file left
    // without a row could never be found again.
    const stored = await db.storage.from(ATTACHMENTS_BUCKET).remove([asset.storage_key]);
    if (stored.error !== null) {
      warn(`  ${asset.id}: could not delete the file (${stored.error.message}); kept.`);
      continue;
    }
    // Never a verified row, whatever the selection said (the database refuses it too).
    const gone = await db.from('assets').delete().eq('id', asset.id).neq('status', 'verified');
    if (gone.error !== null) {
      warn(`  ${asset.id}: could not delete the row (${gone.error.message}).`);
      continue;
    }
    removed += 1;
  }
  log(`Deleted ${String(removed)} of ${String(doomed.length)}.`);
  return { doomed, removed };
}
