import { describe, expect, it } from 'vitest';

import { CLOSE_SHARE, FLICK_DISTANCE, FLICK_SPEED, shouldCloseSheet } from './swipe-close';

const height = 400;

describe('shouldCloseSheet', () => {
  it('closes past a quarter of the sheet’s height, however slowly', () => {
    expect(shouldCloseSheet({ distance: height * CLOSE_SHARE + 1, height, speed: 0 })).toBe(true);
    expect(shouldCloseSheet({ distance: height, height, speed: 0 })).toBe(true);
  });

  it('springs back at or under a quarter of the height when the finger was slow', () => {
    expect(shouldCloseSheet({ distance: height * CLOSE_SHARE, height, speed: 0.1 })).toBe(false);
    expect(shouldCloseSheet({ distance: 40, height, speed: FLICK_SPEED })).toBe(false);
  });

  it('closes on a flick, once it has gone a little way', () => {
    expect(
      shouldCloseSheet({ distance: FLICK_DISTANCE + 1, height, speed: FLICK_SPEED + 0.1 }),
    ).toBe(true);
    expect(shouldCloseSheet({ distance: FLICK_DISTANCE, height, speed: 3 })).toBe(false);
  });

  it('never closes for a sheet that was not pulled down', () => {
    expect(shouldCloseSheet({ distance: 0, height, speed: 5 })).toBe(false);
    expect(shouldCloseSheet({ distance: -30, height, speed: 5 })).toBe(false);
  });

  it('judges a tall sheet by its own height', () => {
    expect(shouldCloseSheet({ distance: 150, height: 800, speed: 0 })).toBe(false);
    expect(shouldCloseSheet({ distance: 150, height: 500, speed: 0 })).toBe(true);
  });
});
