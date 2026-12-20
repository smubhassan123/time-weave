import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./storyline-canvas.module.css', import.meta.url), 'utf8');
const [web = '', phone = ''] = source.split('@media (max-width: 719px)');
const parts = readFileSync(new URL('./period-parts.module.css', import.meta.url), 'utf8');
const [partsWeb = '', partsPhone = ''] = parts.split('@media (max-width: 719px)');

describe('the storyline canvas’s styles (M86)', () => {
  it('sets a title in Newsreader 16px on the web and 14px on a phone, bold for a key event and the selected row', () => {
    expect(web).toMatch(/\.title\s*\{[^}]*font-family: var\(--font-serif\);[^}]*font-size: 16px;/);
    expect(phone).toMatch(/\.title\s*\{[^}]*font-size: 14px;/);
    expect(web).toMatch(
      /\.key \.title,\s*\.row\[aria-current='true'\] \.title\s*\{[^}]*font-weight: 600;/,
    );
  });

  it('puts the date in a column before the title on the web, and under it on a phone', () => {
    expect(web).toMatch(/\.row\s*\{[^}]*grid-template-areas: 'when text';/);
    expect(web).toMatch(/\.when\s*\{[^}]*justify-self: end;[^}]*text-align: right;/);
    expect(phone).toMatch(/\.row\s*\{[^}]*grid-template-areas:\s*'text'\s*'when';/);
    expect(phone).toMatch(/\.when\s*\{[^}]*justify-self: start;/);
  });

  it('draws threads as wide as the layout says (3px unless it sets --thread), frayed ends dashed, dots with paper, filled or dashed, and a gilt knot with a paper ring', () => {
    expect(web).toMatch(/\.thread\s*\{[^}]*stroke-width: var\(--thread, 3\);/);
    expect(web).toMatch(
      /\.fray\s*\{[^}]*stroke-dasharray: [^;]+;[^}]*stroke-width: var\(--thread, 3\);/,
    );
    expect(web).toMatch(/\.dot\s*\{[^}]*fill: var\(--paper\);[^}]*stroke: var\(--pigment\);/);
    expect(web).toMatch(/\.dot\[data-key\]\s*\{[^}]*fill: var\(--pigment\);/);
    expect(web).toMatch(/\.dot\[data-window\]\s*\{[^}]*stroke-dasharray:/);
    expect(web).toMatch(/\.knot\s*\{[^}]*fill: var\(--gilt\);[^}]*stroke: var\(--paper\);/);
    expect(web).toMatch(/\.knotCentre\s*\{[^}]*fill: var\(--paper\);/);
  });

  it('writes a gap in small grey upright sans-serif with tabular numerals, the same on a phone, and draws no line under a date', () => {
    expect(web).toMatch(
      /\.gap\s*\{[^}]*color: var\(--faded-ink\);[^}]*font-family: var\(--font-sans\);[^}]*font-size: 12px;[^}]*font-style: normal;[^}]*font-variant-numeric: tabular-nums;/,
    );
    expect(phone).not.toMatch(/\.gap\s*\{[^}]*(font-|color)/);
    expect(source).not.toMatch(/\.range\b/);
  });

  it('puts the second wash and a 2px rubric line on the selected row, and rubric on the ring of its knot', () => {
    expect(web).toMatch(
      /\.selected\s*\{[^}]*height: var\(--row\);[^}]*border-top: 2px solid var\(--rubric\);[^}]*background: var\(--wash-2\);/,
    );
    expect(web).toMatch(/\.ring\s*\{[^}]*stroke: var\(--rubric\);/);
  });

  it('gives a period a 14px strip with its name written down it', () => {
    expect(web).toMatch(/\.strip\s*\{[^}]*width: 14px;[^}]*writing-mode: vertical-rl;/);
  });

  it('keeps the strip’s text readable: 12px, padded along the text (not across the 14px), above the rows', () => {
    expect(web).toMatch(/\.strip\s*\{[^}]*z-index: 1;/);
    expect(web).toMatch(/\.stripLabel\s*\{[^}]*padding-inline: var\(--space-2\);/);
    expect(web).toMatch(/\.strip\s*\{[^}]*font-size: 12px;/);
    expect(web).not.toMatch(/\.strip\s*\{[^}]*padding-block/);
  });

  it('never cuts the strip’s text across its 14px, only along its length', () => {
    expect(web).toMatch(/\.strip\s*\{[^}]*overflow-x: visible;[^}]*overflow-y: clip;/);
    expect(web).not.toMatch(/\.strip\s*\{[^}]*overflow: hidden;/);
  });

  it('keeps the period’s name in view while its rows scroll (a sticky label in the strip)', () => {
    expect(web).toMatch(/\.stripLabel\s*\{[^}]*position: sticky;[^}]*top: 0;/);
  });

  it('keeps a period’s label above the selected row’s wash, and its years on a line of their own', () => {
    expect(web).toMatch(/\.bandLabel\s*\{[^}]*z-index: 1;/);
    expect(web).toMatch(/\.bandWhen :global\(\.date\)\s*\{[^}]*display: flex;/);
  });

  it('colours the knot and the passage count in gilt, and never clips or cuts a title', () => {
    expect(web).toMatch(/\.passages\s*\{[^}]*color: var\(--gilt\);/);
    expect(source).not.toMatch(/text-overflow|line-clamp|overflow:\s*hidden;[^}]*\.title/);
  });

  it('scrolls inside the page, vertically, under the toolbar', () => {
    expect(web).toMatch(/\.scroller\s*\{[^}]*overflow-y: auto;/);
    expect(web).toMatch(/\.scroller\s*\{[^}]*height: calc\(100dvh - var\(--above\)/);
  });
});

describe('a period’s header and rule (M87)', () => {
  it('sets the name in Newsreader 24px on the web and 19px on a phone', () => {
    expect(partsWeb).toMatch(
      /\.periodName\s*\{[^}]*font-family: var\(--font-serif\);[^}]*font-size: 24px;/,
    );
    expect(partsPhone).toMatch(/\.periodName\s*\{[^}]*font-size: 19px;/);
  });

  it('is a wash band in the plane, as tall as the layout says, so it scrolls with the rows', () => {
    expect(web).toMatch(/\.head\s*\{[^}]*position: absolute;[^}]*height: var\(--head\);/);
    expect(partsWeb).toMatch(/\.head\s*\{[^}]*background: var\(--wash-1\);/);
    expect(web).not.toMatch(/\.head\s*\{[^}]*position: (sticky|fixed)/);
  });

  it('draws the rule above the might-fall rows as a 1px border in the rule colour', () => {
    expect(web).toMatch(/\.mightFall\s*\{[^}]*border-top: 1px solid var\(--rule\);/);
  });
});

describe('the canvas beside the event pane (M88)', () => {
  it('takes the room the pane leaves, and scrolls sideways under the floor its drawing keeps', () => {
    expect(web).toMatch(/\.scroller\s*\{[^}]*flex: 1 1 0;[^}]*min-width: 0;/);
    expect(web).toMatch(/\.scroller\s*\{[^}]*overflow-x: auto;/);
    expect(web).toMatch(/\.plane\s*\{[^}]*min-width: var\(--floor, 0px\);/);
  });
});
