import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { parseServerEnv } from './env';

/**
 * ADR 0004, "The key": no Supabase key is ever a `NEXT_PUBLIC_*` variable, because the browser
 * never talks to Supabase. `env.test.ts` covers the runtime check; this file covers the source.
 */

const root = fileURLToPath(new URL('../..', import.meta.url));
const SKIPPED = new Set(['node_modules', '.next', '.git', 'coverage', 'out']);

function walk(relative: string): string[] {
  const absolute = `${root}${relative}`;
  if (!statSync(absolute).isDirectory()) {
    return [relative];
  }
  return readdirSync(absolute)
    .filter((name) => !SKIPPED.has(name))
    .flatMap((name) => walk(`${relative}/${name}`));
}

const sourceFiles = ['src', 'scripts', 'next.config.ts', '.env.example', '.github']
  .flatMap(walk)
  .filter((file) => !/\.test\.tsx?$/.test(file)); // tests name the variable on purpose

describe('no public Supabase variables', () => {
  it('finds the source files to scan', () => {
    expect(sourceFiles.length).toBeGreaterThan(5);
    expect(sourceFiles).toContain('.env.example');
  });

  it('never names a NEXT_PUBLIC_SUPABASE variable in source, config, or CI', () => {
    const offenders = sourceFiles.filter((file) =>
      readFileSync(`${root}${file}`, 'utf8').includes('NEXT_PUBLIC_SUPABASE'),
    );
    expect(offenders).toEqual([]);
  });

  it('declares no NEXT_PUBLIC_* variable in .env.example', () => {
    const example = readFileSync(`${root}.env.example`, 'utf8');
    const assignments = example.split('\n').filter((line) => /^\s*NEXT_PUBLIC_\w*\s*=/.test(line));
    expect(assignments).toEqual([]);
  });

  it('refuses an environment where a NEXT_PUBLIC_* variable holds either key', () => {
    const base = {
      SUPABASE_URL: 'http://127.0.0.1:54321',
      SUPABASE_ANON_KEY: 'anon-key-value-1234567890',
      SUPABASE_SERVICE_ROLE_KEY: 'service-role-value-abcdefghij',
    };
    expect(() =>
      parseServerEnv({ ...base, NEXT_PUBLIC_SOMETHING: base.SUPABASE_SERVICE_ROLE_KEY }),
    ).toThrow(/NEXT_PUBLIC_SOMETHING must not exist/);
    expect(() => parseServerEnv({ ...base, NEXT_PUBLIC_OTHER: base.SUPABASE_ANON_KEY })).toThrow(
      /NEXT_PUBLIC_OTHER must not exist/,
    );
  });
});
