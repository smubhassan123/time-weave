import { describe, expect, it } from 'vitest';

import { BAR_END_ZONE, BAR_MIN_MOVE, barHiddenAfterScroll } from './bar-hidden';

/** A page 3000px past its first screen, scrolled to `top`. */
const long = (top: number) => ({ top, max: 3000 });

describe('barHiddenAfterScroll', () => {
  it('hides the bar when the reader scrolls down through the story', () => {
    expect(barHiddenAfterScroll(false, 40, long(500))).toBe(true);
    expect(barHiddenAfterScroll(true, 40, long(540))).toBe(true);
  });

  it('brings the bar back on any scroll up, however little', () => {
    expect(barHiddenAfterScroll(true, -BAR_MIN_MOVE, long(500))).toBe(false);
    expect(barHiddenAfterScroll(true, -300, long(200))).toBe(false);
    expect(barHiddenAfterScroll(false, -40, long(500))).toBe(false);
  });

  it('leaves the bar as it was for a movement too small to be a direction', () => {
    expect(barHiddenAfterScroll(true, BAR_MIN_MOVE - 1, long(500))).toBe(true);
    expect(barHiddenAfterScroll(false, BAR_MIN_MOVE - 1, long(500))).toBe(false);
    expect(barHiddenAfterScroll(true, -(BAR_MIN_MOVE - 1), long(500))).toBe(true);
    expect(barHiddenAfterScroll(false, 0, long(500))).toBe(false);
  });

  it('shows the bar at the end of the event, whichever way the reader is going', () => {
    expect(barHiddenAfterScroll(true, 40, long(3000))).toBe(false);
    expect(barHiddenAfterScroll(false, 40, long(3000 - BAR_END_ZONE))).toBe(false);
    expect(barHiddenAfterScroll(true, 0, long(2900))).toBe(false);
    // Just before the end zone a scroll down still hides it.
    expect(barHiddenAfterScroll(false, 40, long(3000 - BAR_END_ZONE - 1))).toBe(true);
  });

  it('shows the bar on a page too short to scroll', () => {
    expect(barHiddenAfterScroll(true, 40, { top: 0, max: 0 })).toBe(false);
    expect(barHiddenAfterScroll(true, 0, { top: 0, max: BAR_END_ZONE })).toBe(false);
    expect(barHiddenAfterScroll(false, 40, { top: 12, max: 90 })).toBe(false);
  });
});
