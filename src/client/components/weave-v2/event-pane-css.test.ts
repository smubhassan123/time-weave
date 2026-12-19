import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const pane = readFileSync(new URL('./event-pane.module.css', import.meta.url), 'utf8');
const bar = readFileSync(new URL('./pane-bar.module.css', import.meta.url), 'utf8');

describe('the event pane’s styles (M88)', () => {
  it('starts at the current pane’s width, never under 240px, and scrolls its own text', () => {
    expect(pane).toMatch(/\.pane\s*\{[^}]*width: clamp\(300px, 28vw, 360px\);/);
    expect(pane).toMatch(/\.pane\s*\{[^}]*min-width: 240px;/);
    expect(pane).toMatch(/\.pane\s*\{[^}]*overflow-y: auto;/);
    // Its text is as long as it is, so it must not make the row taller than the canvas.
    expect(pane).toMatch(/\.pane\s*\{[^}]*contain: size;/);
  });

  it('colours the passage count in gilt and the rubric in rubric', () => {
    expect(pane).toMatch(/\.passages\s*\{[^}]*color: var\(--gilt\);/);
    expect(pane).toMatch(/\.rubric\s*\{[^}]*color: var\(--rubric\);/);
  });

  it('makes the arrows 28px round buttons with a larger target', () => {
    expect(pane).toMatch(/\.round\s*\{[^}]*width: 28px;[^}]*height: 28px;[^}]*border-radius: 50%;/);
    expect(pane).toMatch(/\.round::before\s*\{[^}]*position: absolute;/);
  });

  it('keeps the earlier, later and close buttons together on the rubric’s line, and nothing beside the title', () => {
    expect(pane).toMatch(
      /\.rubricLine\s*\{[^}]*align-items: center;[^}]*justify-content: space-between;/,
    );
    expect(pane).toMatch(/\.buttons\s*\{[^}]*display: flex;[^}]*gap: var\(--space-2\);/);
    expect(pane).not.toContain('.titleLine');
    expect(pane).not.toContain('.arrows');
  });

  it('keeps the tray’s read link at the bottom left and the stacked arrows at the bottom right while it scrolls', () => {
    expect(pane).toMatch(
      /\.foot\s*\{[^}]*position: sticky;[^}]*bottom: 0;[^}]*align-items: flex-end;[^}]*justify-content: space-between;/,
    );
    expect(pane).toMatch(/\.steps\s*\{[^}]*flex-direction: column;/);
    expect(pane).toMatch(/\.steps \.round\s*\{[^}]*width: 40px;[^}]*height: 40px;/);
  });

  it('draws the bar 12px wide with a column-resize cursor, and no touch scrolling from it', () => {
    expect(bar).toMatch(
      /\.bar\s*\{[^}]*width: 12px;[^}]*cursor: col-resize;[^}]*touch-action: none;/,
    );
  });
});
