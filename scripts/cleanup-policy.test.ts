import { describe, expect, it, vi } from 'vitest';

import { ATTACHMENTS_BUCKET as REPO_BUCKET } from '@/server/repo/storage';

import {
  ATTACHMENTS_BUCKET,
  DEFAULT_RETENTION_DAYS,
  describeUpload,
  parseCleanupArgs,
  selectCleanup,
} from './cleanup-policy.mjs';
import type { CleanupAsset } from './cleanup-policy.mjs';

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

describe('the command line', () => {
  it('is a dry run unless --apply is given', () => {
    expect(parseCleanupArgs([])).toEqual({ apply: false, olderThanDays: 7 });
    expect(parseCleanupArgs(['--apply'])).toEqual({ apply: true, olderThanDays: 7 });
  });

  it('takes a retention in days', () => {
    expect(parseCleanupArgs(['--older-than-days', '2'])).toEqual({
      apply: false,
      olderThanDays: 2,
    });
  });

  it('refuses anything it does not know, so a typo never deletes more than it says', () => {
    expect(parseCleanupArgs(['--aply'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--older-than-days'])).toHaveProperty('error');
    expect(parseCleanupArgs(['--older-than-days', 'soon'])).toHaveProperty('error');
  });
});
