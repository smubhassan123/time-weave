import { describe, expect, it } from 'vitest';

import {
  ATTACHMENTS_DIRECTORY,
  backupFolderName,
  describeDatabase,
  dumpPlan,
  keyOfObjectPath,
  objectContentType,
  objectPath,
} from './backup-policy.mjs';
import { ATTACHMENTS_BUCKET } from './cleanup-policy.mjs';

// 2026-12-05T12:00:00Z
const NOW = 1_796_472_000_000;
const URL = 'postgresql://postgres:s3cret@db.example.supabase.co:5432/postgres';

describe('backupFolderName', () => {
  it('is the UTC time, without separators, so folders sort by time', () => {
    expect(backupFolderName(NOW)).toBe('20261205T120000Z');
    expect(backupFolderName(NOW + 1500)).toBe('20261205T120001Z');
    expect(backupFolderName(NOW) < backupFolderName(NOW + 86_400_000)).toBe(true);
  });
});

describe('dumpPlan', () => {
  const plan = dumpPlan(URL);

  it('takes roles, schema and data, in the order a restore applies them', () => {
    expect(plan.map((run) => run.file)).toEqual(['roles.sql', 'schema.sql', 'data.sql']);
  });

  it('points every dump at the given database', () => {
    for (const run of plan) {
      expect(run.args.slice(0, 3)).toEqual(['db', 'dump', `--remote=${URL}`]);
    }
  });

  it('dumps data as COPY for the app and login schemas only, never Storage', () => {
    const data = plan[2]?.args ?? [];
    expect(data).toEqual(expect.arrayContaining(['--data-only', '--use-copy']));
    expect(data.slice(data.indexOf('--schema'))).toEqual(['--schema', 'public,auth']);
    expect(plan[0]?.args).toContain('--role-only');
  });
});

describe('describeDatabase', () => {
  it('names the host and port and never the password', () => {
    expect(describeDatabase(URL)).toBe('db.example.supabase.co:5432');
    expect(describeDatabase(URL)).not.toContain('s3cret');
  });

  it('does not echo something that is not a URL', () => {
    expect(describeDatabase('not a url with a secret')).toBe('the database');
  });
});

describe('objectPath', () => {
  it('puts an object under the attachments folder, keeping its key', () => {
    expect(objectPath('assets/0f1e')).toBe(`${ATTACHMENTS_DIRECTORY}/assets/0f1e`);
    expect(objectPath('tmp/abc')).toBe(`${ATTACHMENTS_DIRECTORY}/tmp/abc`);
  });

  it.each(['', '/etc/passwd', '../x', 'a/../../x', 'a//b', './a', 'a\\b'])('refuses %j', (key) => {
    expect(objectPath(key)).toBeNull();
  });
});

describe('keyOfObjectPath', () => {
  it('is the inverse of objectPath', () => {
    for (const key of ['assets/a1', 'tmp/t', 'graphs/abc/1-1-1.json']) {
      expect(keyOfObjectPath(objectPath(key) ?? '')).toBe(key);
    }
  });

  it('ignores what is not a Storage object, and unsafe paths', () => {
    for (const path of [
      'data.sql',
      'manifest.json',
      'attachments/',
      'attachments/../x',
      'attachments//x',
    ]) {
      expect(keyOfObjectPath(path)).toBeNull();
    }
  });
});

describe('objectContentType', () => {
  it('is JSON for a graph artifact and plain bytes for anything else', () => {
    expect(objectContentType('graphs/abc/1-1-1.json')).toBe('application/json');
    expect(objectContentType('assets/a1')).toBe('application/octet-stream');
  });
});

describe('the bucket', () => {
  it('is the one the cleanup script reads', () => {
    expect(ATTACHMENTS_BUCKET).toBe('attachments');
  });
});
