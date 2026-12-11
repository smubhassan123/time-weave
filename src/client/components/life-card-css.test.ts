import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** The rules inside the wide-screen block of a module, the block being `@media (min-width: 720px)`. */
const wideBlock = (source: string) => source.split('@media (min-width: 720px)')[1] ?? '';

describe('the header’s wordmark', () => {
  it('has a line box as tall as its text, so it sits level with the logo mark', () => {
    const header = css('./site-header.module.css');
    expect(header).toMatch(/\.name\s*\{[^}]*line-height: 1;/);
    expect(header).not.toMatch(/\.name\s*\{[^}]*margin/);
  });

  it('is the same in the author’s bar', () => {
    expect(css('../author/author-shell.module.css')).toMatch(/\.brand\s*\{[^}]*line-height: 1;/);
  });
});

describe('a life card on a wide screen', () => {
  const card = css('./life-card.module.css');
  const wide = wideBlock(card);

  it('has no Arabic name line', () => {
    expect(card).not.toContain('.arabic');
  });

  it('sets the avatar from the name line, the gap and the years line, and centres it on them', () => {
    expect(wide).toMatch(
      /\.tile\s*\{[^}]*--glyph-size: calc\(var\(--name-line\) \+ var\(--block-gap\) \+ var\(--meta-line\)\);/,
    );
    expect(wide).toMatch(/\.tile\s*\{[^}]*--name-line: 26px;[^}]*--meta-line: 16px;/);
    expect(wide).toMatch(/\.tile\s*\{[^}]*align-items: center;/);
    expect(wide).toMatch(/\.tile \.name\s*\{[^}]*line-height: var\(--name-line\);/);
    expect(wide).toMatch(/\.tile \.meta\s*\{[^}]*line-height: var\(--meta-line\);/);
    expect(wide).not.toMatch(/\.tile\s*\{[^}]*--glyph-size: \d+px/);
  });

  it('keeps the 32px avatar for a row, on every width', () => {
    expect(card.split('@media')[0]).toMatch(/\.card\s*\{[^}]*--glyph-size: 32px;/);
  });

  it('keeps the name on one line, and lets the card grow to fit it', () => {
    expect(wide).toMatch(/\.tile \.name\s*\{[^}]*white-space: nowrap;/);
    expect(wide).toMatch(/\.tile\s*\{[^}]*flex: 1 1 auto;/);
    expect(wide).toMatch(/\.feature\s*\{[^}]*flex-grow: 2;/);
  });

  it('leaves the summary out of the card’s width, and keeps its room when there is none', () => {
    expect(card).toMatch(/\.summary\s*\{[^}]*width: 0;[^}]*min-width: 100%;/);
    expect(card).toMatch(
      /\.summary\s*\{[^}]*min-height: calc\(var\(--summary-lines\) \* 1\.45em\);/,
    );
  });
});

describe('the cards of the home page', () => {
  it('wrap in a row that stretches them to one height', () => {
    expect(css('./life-tabs.module.css')).toMatch(
      /\.panel\s*\{[^}]*display: flex;[^}]*flex-wrap: wrap;/,
    );
  });
});
