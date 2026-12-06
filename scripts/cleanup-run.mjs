// The work of `npm run cleanup` (scripts/cleanup.mjs), given a Supabase client so a test can
// give it a fake one. A dry run only reads; deleting happens only when `apply` is true.
import {
  ATTACHMENTS_BUCKET,
  describeRelease,
  describeUpload,
  selectCleanup,
  selectPrunableReleases,
} from './cleanup-policy.mjs';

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
 * `body_refs.assets` of any event revision, or the `about_refs.assets` of any entity revision. Release pins point at those revisions, so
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
    for (const [table, column] of [
      ['event_versions', 'body_refs'],
      ['entity_versions', 'about_refs'],
    ]) {
      const found = rowsOf(
        await db
          .from(table)
          .select(column)
          .contains(column, { assets: [id] })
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

/** Every release (published or not) and the one the site points at, for the retention rules. */
async function readReleases(db) {
  const releases = [];
  for (let from = 0; ; from += PAGE) {
    const page = rowsOf(
      await db
        .from('releases')
        .select('id, number, created_at, published_at')
        .order('created_at')
        .order('id')
        .range(from, from + PAGE - 1),
      'reading releases',
    );
    releases.push(...page);
    if (page.length < PAGE) {
      break;
    }
  }
  const state = rowsOf(
    await db.from('site_state').select('current_release_id').limit(1),
    'reading site_state',
  );
  return { releases, currentReleaseId: state[0]?.current_release_id ?? null };
}

/**
 * Finds the releases past the retention (ADR 0001) and, only with `apply`, prunes each one in a
 * database transaction (`tw_prune_release`, which refuses the live release). A pinned link to a
 * pruned release falls back to the latest release with a notice (plan 9.1).
 */
async function pruneReleases(db, { apply, keepMonths, keepRecent }, { now, log, warn }) {
  const { releases, currentReleaseId } = await readReleases(db);
  const doomed = selectPrunableReleases({
    releases,
    currentReleaseId,
    now,
    keepMonths,
    keepRecent,
  });
  log(
    `${apply ? 'Pruning' : 'Would prune'} ${String(doomed.length)} release(s) outside the last ${String(keepMonths)} month(s) and the ${String(keepRecent)} most recent (${String(releases.length)} in all).`,
  );
  for (const release of doomed) {
    log(`  ${describeRelease(release)}`);
  }
  if (!apply) {
    if (doomed.length > 0) {
      log('Dry run: nothing was pruned. Run with --apply to prune these.');
    }
    return { doomed, removed: 0 };
  }
  let removed = 0;
  for (const release of doomed) {
    const pruned = await db.rpc('tw_prune_release', { p_release_id: release.id });
    if (pruned.error !== null) {
      warn(`  ${describeRelease(release)}: could not prune (${pruned.error.message}); kept.`);
      continue;
    }
    const { items, components, searchDocuments, operations } = pruned.data;
    log(
      `  pruned ${describeRelease(release)} (${String(items)} items, ${String(components)} result links, ${String(searchDocuments)} search documents; ${String(operations)} operation(s) kept)`,
    );
    removed += 1;
  }
  log(`Pruned ${String(removed)} of ${String(doomed.length)}.`);
  return { doomed, removed };
}

/**
 * Finds the unverified uploads past the retention that nothing refers to, says what they are,
 * and, only with `apply`, deletes each file and then its row. With `pruneReleases` it then does
 * the same for old releases. Returns the uploads it selected and how many it deleted, and (when
 * asked) the releases and how many it pruned.
 */
export async function runCleanup(db, args, io) {
  const uploads = await cleanUploads(db, args, io);
  if (!args.pruneReleases) {
    return uploads;
  }
  const releases = await pruneReleases(db, args, io);
  return { ...uploads, releases };
}

/** The unverified-uploads half of the run. */
async function cleanUploads(db, { apply, olderThanDays }, { now, log, warn }) {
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
