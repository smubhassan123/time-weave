import { describe, expect, it } from 'vitest';

import { BAR, CANVAS_ROOM, PANE_MIN, clampPaneWidth, paneMax } from './pane-width';

describe('the width of the event pane', () => {
  it('holds a width between 240px and what leaves the canvas its room', () => {
    expect(clampPaneWidth(320, 1280)).toBe(320);
    expect(clampPaneWidth(100, 1280)).toBe(PANE_MIN);
    expect(clampPaneWidth(-50, 1280)).toBe(PANE_MIN);
    expect(clampPaneWidth(5000, 1280)).toBe(1280 - CANVAS_ROOM - BAR);
  });

  it('rounds to whole pixels, as a drag produces fractions', () => {
    expect(clampPaneWidth(320.6, 1280)).toBe(321);
  });

  it('keeps its 240px in a row too narrow for the canvas’s room', () => {
    expect(paneMax(300)).toBe(PANE_MIN);
    expect(clampPaneWidth(500, 300)).toBe(PANE_MIN);
  });
});
