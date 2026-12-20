import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** The rules before and inside the phone block of a module, the block being `@media (max-width: 719px)`. */
const phoneSplit = (source: string) => {
  const [web = '', phone = ''] = source.split('@media (max-width: 719px)');
  return { web, phone };
};

describe('weave v2’s toolbar CSS on a phone (M101)', () => {
  const { web, phone } = phoneSplit(css('./weave-v2-toolbar.module.css'));

  it('wraps to two rows, with the lives (or Everyone) taking the whole first row', () => {
    expect(phone).toMatch(/\.toolbar\s*\{[^}]*flex-wrap: wrap;/);
    expect(phone).toMatch(/\.lives,\s*\.everyone\s*\{[^}]*flex: 0 0 100%;/);
  });

  it('puts Years at the left of the second row, so Share and View end up at its right', () => {
    expect(phone).toMatch(/\.years\s*\{[^}]*margin-inline-end: auto;/);
  });

  it('keeps the toolbar low: 4px above and below, 4px between the rows', () => {
    expect(phone).toMatch(/\.toolbar\s*\{[^}]*gap: var\(--space-1\) var\(--space-2\);/);
    expect(phone).toMatch(/\.toolbar\s*\{[^}]*padding: var\(--space-1\) 0;/);
  });

  it('makes Share and View round 44px outline buttons, and Share is not the dark pill', () => {
    expect(phone).toMatch(
      /\.toolbar \.share > button,\s*\.toolbar \.menu > div > button\s*\{[^}]*width: 44px;[^}]*min-width: 44px;[^}]*height: 44px;[^}]*min-height: 44px;[^}]*border: 1px solid var\(--border\);[^}]*border-radius: 50%;[^}]*background: var\(--paper\);/,
    );
    expect(phone).not.toMatch(/background: var\(--ink\)/);
  });

  it('hides the words of Share and View on a phone without taking them from a screen reader', () => {
    for (const file of ['./weave-v2-share.module.css', './weave/view-menu.module.css']) {
      const { phone: rules } = phoneSplit(css(file));
      expect(rules).toMatch(/\.label\s*\{[^}]*position: absolute;[^}]*clip-path: inset\(50%\);/);
      expect(rules).not.toMatch(/display: none/);
    }
    expect(phoneSplit(css('./weave-v2-share.module.css')).phone).toMatch(
      /\.icon\s*\{[^}]*display: block;/,
    );
  });

  it('leaves the web as it was: one row, no wrapping, the lives taking the room', () => {
    expect(web).toMatch(/\.toolbar\s*\{[^}]*display: flex;/);
    expect(web).not.toMatch(/flex-wrap/);
    expect(web).toMatch(/\.lives\s*\{[^}]*flex: 1 1 0;/);
    expect(css('./weave-v2-share.module.css').split('@media')[0]).toMatch(
      /\.icon\s*\{[^}]*display: none;/,
    );
  });

  it('takes the shell’s top padding off the canvas state, so the toolbar sits under the header', () => {
    const page = phoneSplit(css('../../app/(public)/weaves/v2/page.module.css'));
    expect(page.phone).toMatch(/\.canvas\s*\{[^}]*margin-top: calc\(-1 \* var\(--space-block\)\);/);
  });
});
