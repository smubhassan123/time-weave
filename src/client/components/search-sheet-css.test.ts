import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

const [web = '', phone = ''] = css('./sheet.module.css').split('@media (max-width: 719px)');

describe('the search sheets keep one size (M91)', () => {
  it('has a fixed height from the screen, not only a maximum, on the web and on a phone', () => {
    expect(web).toMatch(
      /\.fixed\s*\{[^}]*\n {2}height: min\(640px, calc\(100dvh - 2 \* var\(--space-4\)\)\);/,
    );
    expect(phone).toMatch(/\.tall,\s*\.fixed\s*\{[^}]*height: calc\(100dvh - var\(--space-8\)\);/);
  });

  it('does not scroll the body of a fixed sheet, so that the search box stays', () => {
    expect(web).toMatch(/\.fixed \.body\s*\{[^}]*overflow-y: hidden;/);
  });

  it.each(['./weave-v2-add-life.module.css', './life-switcher.module.css'])(
    'fills the sheet and scrolls the results under the search box in %s',
    (name) => {
      const source = css(name);
      expect(source).toMatch(/\.(add|body)\s*\{[^}]*flex: 1;[^}]*min-height: 0;/);
      expect(source).toMatch(
        /\.rows\s*\{[^}]*flex: 1;[^}]*min-height: 0;[^}]*overflow-y: auto;[^}]*scrollbar-gutter: stable;/,
      );
    },
  );
});
