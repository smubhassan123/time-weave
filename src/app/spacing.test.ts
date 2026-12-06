import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const GLOBALS = readFileSync(resolve(import.meta.dirname, 'globals.css'), 'utf8');

/** The public CSS: every module under the components and the public pages, minus the author's editor. */
const PUBLIC_ROOTS = ['src/client/components', 'src/app/(public)'];
const AUTHOR_SIDE = `${sep}rich-text-editor${sep}`;

function cssModules(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.module.css'))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => !file.includes(AUTHOR_SIDE));
}

const SPACING_PROPERTY = /^(margin|padding|inset)(-|$)|^(gap|row-gap|column-gap)$/;
/** A length in px, rem or em. Percentages, viewport units and env() are not raw lengths. */
const RAW_LENGTH = /(?<![\w.-])-?\d*\.?\d+(px|rem|em)\b/g;
/** The hairline nudges the scale does not cover. */
const HAIRLINES = new Set(['1px', '2px']);

/** Every raw spacing length outside the scale, as `file:line property: value`. */
function rawSpacing(file: string): string[] {
  const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );
  const found: string[] = [];
  for (const match of css.matchAll(/([\w-]+)\s*:\s*([^;{}]+);/g)) {
    const [, property = '', value = ''] = match;
    if (!SPACING_PROPERTY.test(property)) {
      continue;
    }
    const lengths = value.match(RAW_LENGTH) ?? [];
    if (lengths.some((length) => !HAIRLINES.has(length))) {
      const line = css.slice(0, match.index).split('\n').length;
      found.push(`${relative(ROOT, file)}:${String(line)} ${property}: ${value.trim()}`);
    }
  }
  return found;
}

describe('the spacing scale', () => {
  // The declarations before the phone block, which redefines only the rhythm tokens.
  const base = GLOBALS.slice(0, GLOBALS.indexOf('/* Phones'));
  const tokens: Record<string, string> = Object.fromEntries(
    [...base.matchAll(/(--space-[\w-]+):\s*([^;]+);/g)].map((m) => [
      m[1] ?? '',
      (m[2] ?? '').trim(),
    ]),
  );

  it('is 4, 8, 12, 16, 24, 32, 48 and 64 px', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((step) => tokens[`--space-${String(step)}`])).toEqual([
      '4px',
      '8px',
      '12px',
      '16px',
      '24px',
      '32px',
      '48px',
      '64px',
    ]);
  });

  it('has block, section and footer rhythms that phones step down from', () => {
    expect([tokens['--space-block'], tokens['--space-section'], tokens['--space-footer']]).toEqual([
      'var(--space-6)',
      'var(--space-7)',
      'var(--space-8)',
    ]);
    const phones = GLOBALS.slice(GLOBALS.indexOf('@media (max-width: 719px)'));
    expect(phones).toMatch(/--space-block:\s*var\(--space-5\)/);
    expect(phones).toMatch(/--space-section:\s*var\(--space-6\)/);
    expect(phones).toMatch(/--space-footer:\s*var\(--space-7\)/);
  });
});

describe('public CSS spacing', () => {
  const files = PUBLIC_ROOTS.flatMap((dir) => cssModules(resolve(ROOT, dir)));

  it('finds the public modules', () => {
    expect(files.length).toBeGreaterThan(40);
    expect(files.some((file) => file.includes('rich-text-editor'))).toBe(false);
  });

  it('uses no raw px, rem or em spacing outside the scale', () => {
    expect(files.flatMap(rawSpacing)).toEqual([]);
  });
});
