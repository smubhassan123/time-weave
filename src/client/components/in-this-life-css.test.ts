import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./in-this-life.module.css', import.meta.url), 'utf8');

/** The rules of the phone block of the module, the block being `@media (max-width: 719px)`. */
const phoneBlock = css.split('@media (max-width: 719px)')[1] ?? '';
/** What is written before it: the rules for every width. */
const everyWidth = css.split('@media')[0] ?? '';

describe('the In this life card on a phone', () => {
  it('has a phone block', () => {
    expect(phoneBlock).not.toBe('');
  });

  it('does not scroll inside: the list grows with the page, or the sheet it is in', () => {
    expect(phoneBlock).toMatch(/\.list\s*\{[^}]*max-height: none;[^}]*overflow: visible;/);
  });

  it('keeps the inner scroll on a wide screen', () => {
    expect(everyWidth).toMatch(/\.list\s*\{[^}]*max-height: 440px;[^}]*overflow-y: auto;/);
  });

  it('stacks a period’s header: the name on its own line, the years and count under it', () => {
    expect(phoneBlock).toMatch(/\.header\s*\{[^}]*display: grid;[^}]*min-height: 44px;/);
    expect(phoneBlock).toMatch(/\.meta\s*\{[^}]*grid-column: 2;/);
  });

  it('leaves out the " · " before the years, which has nothing to follow on its own line', () => {
    expect(phoneBlock).toMatch(/\.metaLead\s*\{[^}]*display: none;/);
  });
});

describe('the years of a row', () => {
  it('never break inside a range, at any width', () => {
    expect(everyWidth).toMatch(/\.year\s*\{[^}]*white-space: nowrap;/);
  });

  it('are given a column as wide as the widest range', () => {
    expect(everyWidth).toMatch(/--year-width: (7[4-9]|8\d)px;/);
  });

  it('still show one calendar of the reader’s two', () => {
    expect(css).toContain(":global(html[data-dates='ah-ce']) .year :global(.date-ce)");
    expect(css).toContain(":global(html[data-dates='ce-ah']) .year :global(.date-ah)");
  });
});
