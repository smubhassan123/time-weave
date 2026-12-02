import { describe, expect, it } from 'vitest';

import { decideLocalDb, isLocalUrl, readDotenvValue } from './local-db-policy.mjs';

describe('isLocalUrl', () => {
  it.each([
    'http://127.0.0.1:54321',
    'http://localhost:54321',
    'https://LOCALHOST',
    'http://[::1]:54321',
    'http://0.0.0.0:54321',
  ])('treats %s as local', (value) => {
    expect(isLocalUrl(value)).toBe(true);
  });

  it.each([
    'https://lwwzlnnbntvktfxqrlcj.supabase.co',
    'http://localhost.example.com',
    'http://127.0.0.1.example.com',
    'ftp://127.0.0.1',
    'not a url',
    '',
  ])('treats %j as not local', (value) => {
    expect(isLocalUrl(value)).toBe(false);
  });
});

describe('decideLocalDb', () => {
  it('runs by default, with no URL chosen', () => {
    expect(decideLocalDb({ skipFlag: undefined, supabaseUrl: undefined })).toEqual({ run: true });
    expect(decideLocalDb({ skipFlag: '', supabaseUrl: '' })).toEqual({ run: true });
    expect(decideLocalDb({ skipFlag: '0', supabaseUrl: '  ' })).toEqual({ run: true });
  });

  it('runs when SUPABASE_URL is local', () => {
    expect(decideLocalDb({ skipFlag: undefined, supabaseUrl: 'http://127.0.0.1:54321' })).toEqual({
      run: true,
    });
  });

  it('skips when SKIP_LOCAL_DB=1, even with a local URL', () => {
    expect(decideLocalDb({ skipFlag: '1', supabaseUrl: 'http://127.0.0.1:54321' })).toEqual({
      run: false,
      reason: 'SKIP_LOCAL_DB=1',
    });
  });

  it('skips when SUPABASE_URL is hosted', () => {
    const decision = decideLocalDb({
      skipFlag: undefined,
      supabaseUrl: 'https://abcdefgh.supabase.co',
    });
    expect(decision.run).toBe(false);
  });

  it('skips when SUPABASE_URL is not a URL, leaving the error to the server env check', () => {
    expect(decideLocalDb({ skipFlag: undefined, supabaseUrl: 'oops' }).run).toBe(false);
  });
});

describe('readDotenvValue', () => {
  it('reads plain, quoted, exported, and commented values', () => {
    const text = [
      '# SUPABASE_URL=http://comment',
      'OTHER=1',
      'export SUPABASE_URL = "http://127.0.0.1:54321"',
      '',
    ].join('\n');
    expect(readDotenvValue(text, 'SUPABASE_URL')).toBe('http://127.0.0.1:54321');
    expect(readDotenvValue('SUPABASE_URL=http://localhost:1 # local\r\n', 'SUPABASE_URL')).toBe(
      'http://localhost:1',
    );
    expect(readDotenvValue("SUPABASE_URL='http://x'", 'SUPABASE_URL')).toBe('http://x');
  });

  it('returns undefined when absent and the last assignment when repeated', () => {
    expect(readDotenvValue('A=1', 'SUPABASE_URL')).toBeUndefined();
    expect(readDotenvValue('SUPABASE_URL=a\nSUPABASE_URL=b', 'SUPABASE_URL')).toBe('b');
    expect(readDotenvValue('SUPABASE_URL=', 'SUPABASE_URL')).toBe('');
  });
});
