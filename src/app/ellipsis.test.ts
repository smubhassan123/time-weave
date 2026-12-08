import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');

/** The public CSS, as in spacing.test.ts: the components and the public pages, minus the author's editor. */
const PUBLIC_ROOTS = ['src/client/components', 'src/app/(public)'];
const AUTHOR_SIDE = `${sep}rich-text-editor${sep}`;

/**
 * Where a rule may cut text short (M69). No reader text that carries meaning ends in an
 * ellipsis on a phone; it wraps. The weave canvas places its labels by room and opens the whole
 * event on a tap (M65), and a life card's summary is a teaser that a phone does not show at all.
 */
const ALLOWED = new Set([
  'src/client/components/weave/weave-canvas.module.css',
  'src/client/components/life-card.module.css',
]);

function cssModules(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.module.css'))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => !file.includes(AUTHOR_SIDE));
}

const CUTS_TEXT = /(?:text-overflow\s*:\s*ellipsis|line-clamp\s*:)/;

describe('public CSS that cuts text short', () => {
  const files = PUBLIC_ROOTS.flatMap((dir) => cssModules(resolve(ROOT, dir)));

  it('finds the public modules, and the allowed ones among them', () => {
    expect(files.length).toBeGreaterThan(40);
    for (const allowed of ALLOWED) {
      expect(files.map((file) => relative(ROOT, file))).toContain(allowed);
    }
  });

  it('has no text-overflow: ellipsis or line-clamp outside the allowed files', () => {
    const cutting = files
      .map((file) => relative(ROOT, file))
      .filter((file) => !ALLOWED.has(file))
      .filter((file) =>
        CUTS_TEXT.test(readFileSync(resolve(ROOT, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')),
      );
    expect(cutting).toEqual([]);
  });

  it('lets the allowed files cut only what they are allowed to', () => {
    const cuts = (file: string) =>
      [...readFileSync(resolve(ROOT, file), 'utf8').matchAll(/text-overflow|line-clamp/g)].length;
    // The canvas's two label rules; the card's summary clamps, and nothing else of it is cut.
    expect(cuts('src/client/components/weave/weave-canvas.module.css')).toBe(2);
    expect(
      readFileSync(resolve(ROOT, 'src/client/components/life-card.module.css'), 'utf8'),
    ).not.toContain('text-overflow');
  });
});
