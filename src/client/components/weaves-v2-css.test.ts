import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** The rules before and inside the phone block of a module, the block being `@media (max-width: 719px)`. */
const phoneSplit = (source: string) => {
  const [web = '', phone = ''] = source.split('@media (max-width: 719px)');
  return { web, phone };
};

describe('weave v2’s landing on the web and on a phone', () => {
  const picker = phoneSplit(css('./weaves-v2-picker.module.css'));

  it('keeps Show weave on the row of the search box on the web, and pins it above the tab bar under 720px', () => {
    expect(picker.web).toMatch(/\.search\s*\{[^}]*display: flex;[^}]*align-items: center;/);
    expect(picker.web).not.toMatch(/position: fixed/);
    expect(picker.phone).toMatch(
      /\.dock\s*\{[^}]*position: fixed;[^}]*bottom: var\(--screen-bottom/,
    );
    // A short fade above the button, which lets clicks through to the page under it.
    expect(picker.phone).toMatch(/linear-gradient\(to bottom, transparent, var\(--ground\)/);
    expect(picker.phone).toMatch(/\.dock\s*\{[^}]*pointer-events: none;/);
    expect(picker.phone).toMatch(/\.go\s*\{[^}]*width: 100%;[^}]*height: 48px;/);
  });

  it('has 44px rows and search box, and 8px between rows and 32px between sections', () => {
    expect(picker.web).toMatch(/\.row\s*\{[^}]*min-height: 44px;/);
    expect(picker.web).toMatch(/\.rows\s*\{[^}]*gap: var\(--space-2\);/);
    expect(picker.web).toMatch(/\.picker\s*\{[^}]*gap: var\(--space-6\);/);
    expect(css('./life-search-box.module.css')).toMatch(/\.input\s*\{[^}]*height: 44px;/);
  });

  it('leaves room under the last row of the page for the pinned button', () => {
    const page = phoneSplit(
      readFileSync(
        new URL('../../app/(public)/weaves/v2/page.module.css', import.meta.url),
        'utf8',
      ),
    );
    expect(page.phone).toMatch(/\.landing\s*\{[^}]*padding-bottom: var\(--space-8\);/);
  });

  it('keeps the dock inside the page’s side padding, and the canvas state as wide as the window', () => {
    expect(picker.phone).toMatch(/\.dock\s*\{[^}]*padding: [^;]*var\(--page-inline\)/);
    const page = css('../../app/(public)/weaves/v2/page.module.css');
    expect(page).toMatch(
      /\.canvas\s*\{[^}]*width: 100vw;[^}]*margin-inline: calc\(50% - 50vw\);[^}]*padding-inline: var\(--page-inline\);/,
    );
    expect(page).toMatch(/:global\(html\):has\(\.canvas\)\s*\{[^}]*overflow-x: clip;/);
    expect(css('./public-shell.module.css')).toMatch(
      /\.shell\s*\{[^}]*--page-inline: clamp\([^}]*padding: 0 var\(--page-inline\);/,
    );
  });
});

describe('the side column of weave v2’s landing', () => {
  const side = css('./weaves-v2-side.module.css');

  it('lays the periods out two to a row, 56px high, with a mark on the left that alternates', () => {
    expect(side).toMatch(/\.cards\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(side).toMatch(/\.card,\s*\.suggestion\s*\{[^}]*min-height: 56px;/);
    expect(side).toMatch(/\.card::before\s*\{[^}]*background: var\(--gilt\);/);
    expect(side).toMatch(/nth-child\(even\) \.card::before\s*\{[^}]*background: var\(--rule\);/);
  });
});

describe('weave v2’s toolbar', () => {
  const toolbar = phoneSplit(css('./weave-v2-toolbar.module.css'));

  it('has Weave | List and the way back in the bar on the web, and only in the View menu on a phone', () => {
    // The View menu itself is there on every width: it holds the switches and Display settings.
    expect(toolbar.web).not.toMatch(/\.menu\s*\{[^}]*display: none;/);
    expect(toolbar.web).toMatch(/\.onPhone\s*\{[^}]*display: none;/);
    expect(toolbar.phone).toMatch(/\.switch,\s*\.back\s*\{[^}]*display: none;/);
    expect(toolbar.phone).toMatch(/\.onPhone\s*\{[^}]*display: block;/);
  });

  it('gives the two halves of the toggle the same width', () => {
    expect(toolbar.web).toMatch(/\.switch > div > \*\s*\{[^}]*min-width: 80px;/);
  });
});

describe('the chips’ "+ Add a life"', () => {
  it('styles only its link or button, so the closed sheet beside it on weave v2 stays hidden', () => {
    const chips = css('./weave/life-chips.module.css');
    expect(chips).not.toMatch(/\.add > \*/);
    expect(chips).toMatch(/\.add > :is\(a, button\)\s*\{[^}]*display: flex;/);
  });
});
