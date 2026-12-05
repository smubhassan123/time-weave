import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

import { ATTACHMENTS_BUCKET as REPO_BUCKET } from '@/server/repo/storage';

import {
  ATTACHMENTS_BUCKET,
  DEFAULT_KEEP_MONTHS,
  DEFAULT_KEEP_RECENT,
  DEFAULT_RETENTION_DAYS,
  describeRelease,
  describeUpload,
  parseCleanupArgs,
  selectCleanup,
  selectPrunableReleases,
} from './cleanup-policy.mjs';
import type { CleanupAsset, CleanupRelease } from './cleanup-policy.mjs';

vi.mock('server-only', () => ({}));

// 2026-12-05T12:00:00Z, and the moments N days before it.
const NOW = 1_796_472_000_000;
const AGO = {
  2: '2026-12-03T12:00:00Z',
  6: '2026-11-29T12:00:00Z',
  7: '2026-11-28T12:00:00Z',
  8: '2026-11-27T12:00:00Z',
  30: '2026-11-05T12:00:00Z',
} as const;

const upload = (id: string, patch: Partial<CleanupAsset> = {}): CleanupAsset => ({
  id,
  status: 'pending',
  storage_key: `tmp/${id}`,
  created_at: AGO[30],
  byte_size: 10,
  ...patch,
});

const select = (assets: CleanupAsset[], referenced: string[] = [], olderThanDays = 7) =>
  selectCleanup({ assets, referenced: new Set(referenced), now: NOW, olderThanDays }).map(
    (asset) => asset.id,
  );

describe('which uploads cleanup selects', () => {
  it('selects an unverified temporary upload past the retention, pending or rejected', () => {
    expect(select([upload('a'), upload('b', { status: 'rejected' })])).toEqual(['a', 'b']);
  });

  it('keeps an upload that is still within the retention', () => {
    expect(select([upload('new', { created_at: AGO[6] })])).toEqual([]);
    expect(select([upload('edge', { created_at: AGO[7] })])).toEqual([]);
    expect(select([upload('old', { created_at: AGO[8] })])).toEqual(['old']);
    expect(select([upload('new', { created_at: AGO[2] })], [], 1)).toEqual(['new']);
  });

  it('never selects a verified file, attached or not', () => {
    const verified = upload('v', { status: 'verified', storage_key: 'assets/v' });
    expect(select([verified])).toEqual([]);
    // Even a verified row that somehow still has a temporary key.
    expect(select([{ ...verified, storage_key: 'tmp/v' }])).toEqual([]);
  });

  it('never selects a file an event attaches or a text or release refers to', () => {
    expect(select([upload('attached'), upload('free')], ['attached'])).toEqual(['free']);
  });

  it('never selects anything outside the temporary keys', () => {
    expect(select([upload('x', { storage_key: 'assets/x' })])).toEqual([]);
  });

  it('keeps the bucket and the retention in step with the app', () => {
    expect(ATTACHMENTS_BUCKET).toBe(REPO_BUCKET);
    expect(DEFAULT_RETENTION_DAYS).toBe(7);
  });

  it('describes a file on one line', () => {
    expect(describeUpload(upload('a'))).toContain('a  pending');
  });
});

const DEFAULTS = {
  apply: false,
  olderThanDays: 7,
  pruneReleases: false,
  keepMonths: 24,
  keepRecent: 20,
};

describe('the command line', () => {
  it('is a dry run unless --apply is given', () => {
    expect(parseCleanupArgs([])).toEqual(DEFAULTS);
    expect(parseCleanupArgs(['--apply'])).toEqual({ ...DEFAULTS, apply: true });
  });

  it('takes a retention in days', () => {
    expect(parseCleanupArgs(['--older-than-days', '2'])).toEqual({ ...DEFAULTS, olderThanDays: 2 });
  });

  it('prunes releases only when asked, with the retention of ADR 0001 unless changed', () => {
    expect(parseCleanupArgs(['--prune-releases'])).toEqual({ ...DEFAULTS, pruneReleases: true });
    expect(
      parseCleanupArgs(['--prune-releases', '--keep-months', '12', '--keep-recent', '5']),
    ).toEqual({ ...DEFAULTS, pruneReleases: true, keepMonths: 12, keepRecent: 5 });
    expect(DEFAULT_KEEP_MONTHS).toBe(24);
    expect(DEFAULT_KEEP_RECENT).toBe(20);
  });

  it('refuses a release retention without --prune-releases, so it is never a silent no-op', () => {
    expect(parseCleanupArgs(['--keep-months', '12'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--keep-recent', '5'])).toHaveProperty('error');
  });

  it('refuses anything it does not know, so a typo never deletes more than it says', () => {
    expect(parseCleanupArgs(['--aply'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--older-than-days'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--older-than-days', 'soon'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--prune-releases', '--keep-recent', '-1'])).toHaveProperty('error');
  });
});

// 2026-12-05T12:00:00Z (NOW above) minus 24 months is 2024-12-05T12:00:00Z.
const published = (number: number, at: string): CleanupRelease => ({
  id: `r${String(number)}`,
  number,
  created_at: at,
  published_at: at,
});
const candidate = (id: string, at: string): CleanupRelease => ({
  id,
  number: null,
  created_at: at,
  published_at: null,
});
const prunable = (
  releases: CleanupRelease[],
  currentReleaseId: string | null,
  options: { keepMonths?: number; keepRecent?: number } = {},
) =>
  selectPrunableReleases({ releases, currentReleaseId, now: NOW, ...options }).map(
    (release) => release.id,
  );

describe('which releases cleanup may prune', () => {
  const old = '2024-01-01T00:00:00Z';
  const inside = '2025-06-01T00:00:00Z';

  it('selects a release outside the window that is not among the most recent', () => {
    const releases = [1, 2, 3, 4, 5].map((n) => published(n, old));
    expect(prunable(releases, 'r5', { keepRecent: 2 })).toEqual(['r1', 'r2', 'r3']);
  });

  it('never selects the live release, however old, even when it is not the newest', () => {
    const releases = [1, 2, 3].map((n) => published(n, old));
    expect(prunable(releases, 'r1', { keepRecent: 1 })).toEqual(['r2']);
  });

  it('keeps every release inside the window, and prunes the one just outside it', () => {
    const releases = [
      published(1, '2024-12-05T11:59:59Z'),
      published(2, '2024-12-05T12:00:00Z'),
      published(3, inside),
      published(4, '2026-12-01T00:00:00Z'),
    ];
    expect(prunable(releases, 'r4', { keepRecent: 0 })).toEqual(['r1']);
  });

  it('keeps the most recent N published releases, even when they are old', () => {
    const releases = [1, 2, 3, 4].map((n) => published(n, old));
    expect(prunable(releases, null, { keepRecent: 2 })).toEqual(['r1', 'r2']);
    expect(prunable(releases, null, { keepRecent: 0 })).toEqual(['r1', 'r2', 'r3', 'r4']);
    expect(prunable(releases, null)).toEqual([]);
  });

  it('prunes a candidate only once it is older than the window, whatever the other rules say', () => {
    const releases = [
      published(1, old),
      candidate('c-old', old),
      candidate('c-new', '2026-12-05T11:00:00Z'),
    ];
    expect(prunable(releases, 'r1', { keepRecent: 5 })).toEqual(['c-old']);
  });

  it('names a release on one line', () => {
    expect(describeRelease(published(7, old))).toBe('release 7  published 2024-01-01T00:00:00Z');
    expect(describeRelease(candidate('c1', old))).toContain('candidate c1');
  });

  it('never prunes the live release, one inside the window, or one of the most recent N (property)', () => {
    const two = (n: number) => String(n).padStart(2, '0');
    // A moment as an ISO string, from a month count since year 0: no Date, and strings of this
    // shape sort in time order, so the check below compares them as text.
    const at = (months: number, day: number, hour: number) =>
      `${String(Math.floor(months / 12))}-${two((months % 12) + 1)}-${two(day)}T${two(hour)}:00:00Z`;
    const nowMonths = 2026 * 12 + 11; // December 2026; NOW is the 5th at 12:00
    const releaseList = fc
      .array(
        fc.record({
          ageMonths: fc.integer({ min: 0, max: 60 }),
          day: fc.integer({ min: 1, max: 28 }),
          hour: fc.integer({ min: 0, max: 23 }),
          isCandidate: fc.boolean(),
        }),
        { maxLength: 40 },
      )
      .map((items) =>
        items.map((item, index): CleanupRelease => {
          const when = at(nowMonths - item.ageMonths, item.day, item.hour);
          return item.isCandidate
            ? candidate(`c${String(index)}`, when)
            : published(index + 1, when);
        }),
      );
    fc.assert(
      fc.property(
        releaseList,
        fc.nat({ max: 40 }),
        fc.integer({ min: 0, max: 36 }),
        fc.nat({ max: 45 }),
        (releases, currentIndex, keepMonths, keepRecent) => {
          const current = releases[currentIndex]?.id ?? null;
          const chosen = selectPrunableReleases({
            releases,
            currentReleaseId: current,
            now: NOW,
            keepMonths,
            keepRecent,
          });
          const cutoff = at(nowMonths - keepMonths, 5, 12);
          const newest = new Set(
            releases
              .filter((release) => release.published_at !== null)
              .sort((a, b) => (b.number ?? 0) - (a.number ?? 0))
              .slice(0, keepRecent)
              .map((release) => release.id),
          );
          for (const release of chosen) {
            expect(release.id).not.toBe(current);
            expect(newest.has(release.id)).toBe(false);
            expect((release.published_at ?? release.created_at) < cutoff).toBe(true);
            expect(releases).toContain(release);
          }
        },
      ),
    );
  });
});
