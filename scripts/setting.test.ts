import { describe, expect, it } from 'vitest';

import { setting } from './setting.mjs';

const files: Record<string, string> = {
  '.env.local': 'SUPABASE_URL=http://local\nBLANK=\n',
  '.env': 'SUPABASE_URL=http://file\nONLY_IN_ENV_FILE="quoted value"\n',
};
const read = (file: string) => files[file];

describe('a setting for the scripts', () => {
  it('prefers the environment to every file', () => {
    expect(setting('SUPABASE_URL', { env: { SUPABASE_URL: ' http://env ' }, read })).toBe(
      'http://env',
    );
  });

  it('then reads .env.local before .env', () => {
    expect(setting('SUPABASE_URL', { env: {}, read })).toBe('http://local');
    expect(setting('ONLY_IN_ENV_FILE', { env: {}, read })).toBe('quoted value');
  });

  it('treats a blank value as not set, and a missing file as empty', () => {
    expect(setting('BLANK', { env: { BLANK: '  ' }, read })).toBeUndefined();
    expect(setting('NOPE', { env: {}, read })).toBeUndefined();
    expect(setting('SUPABASE_URL', { env: {}, read: () => undefined })).toBeUndefined();
  });
});
