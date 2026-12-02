import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/** ADR 0004 and ADR 0006, as rules about the source: who may sign up, and who may hold the service role. */

const root = fileURLToPath(new URL('..', import.meta.url));
const sources = readdirSync(root, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.tsx?$/.test(file))
  .map((file) => ({ file, text: readFileSync(`${root}${file}`, 'utf8') }));

const offenders = (pattern: RegExp, within = '') =>
  sources
    .filter(({ file, text }) => file.startsWith(within) && pattern.test(text))
    .map(({ file }) => file);

describe('access rules in the source', () => {
  it('finds the source files to scan', () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it('never signs anyone up: no call, no page, no link (the author is created by the owner)', () => {
    expect(offenders(/\bsignUp\b|['"`/]sign-?up\b/i)).toEqual([]);
  });

  it('keeps the service-role client out of pages and route handlers: only repositories import it', () => {
    expect(offenders(/service-role-client|serviceRoleClient/, 'app/')).toEqual([]);
  });
});
