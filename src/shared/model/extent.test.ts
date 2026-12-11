import { describe, expect, it } from 'vitest';

import type { NumrangeBounds } from './bounds';
import { compareBounds, extentWithin, extentsOverlap } from './extent';

/** `[lower, upper)`; a missing side is open. */
const extent = (lower: number | null, upper: number | null): NumrangeBounds => ({
  lower: lower === null ? null : String(lower),
  lowerInclusive: lower !== null,
  upper: upper === null ? null : String(upper),
  upperInclusive: false,
});

describe('extentWithin', () => {
  it('holds an extent whose every point is inside the other, edges included', () => {
    expect(extentWithin(extent(150, 160), extent(100, 200))).toBe(true);
    expect(extentWithin(extent(100, 200), extent(100, 200))).toBe(true);
    expect(extentWithin(extent(90, 160), extent(100, 200))).toBe(false);
    expect(extentWithin(extent(150, 210), extent(100, 200))).toBe(false);
  });

  it('holds everything on the open side of the outer extent', () => {
    expect(extentWithin(extent(250, 260), extent(100, null))).toBe(true);
    expect(extentWithin(extent(90, 260), extent(100, null))).toBe(false);
    expect(extentWithin(extent(10, 20), extent(null, 100))).toBe(true);
    expect(extentWithin(extent(90, 160), extent(null, 100))).toBe(false);
    expect(extentWithin(extent(1, 2), extent(null, null))).toBe(true);
  });

  it('holds an extent with an open side only in an outer extent that is open there too', () => {
    expect(extentWithin(extent(null, 150), extent(100, 200))).toBe(false);
    expect(extentWithin(extent(150, null), extent(100, 200))).toBe(false);
    expect(extentWithin(extent(null, 150), extent(null, 200))).toBe(true);
    expect(extentWithin(extent(150, null), extent(100, null))).toBe(true);
  });
});

describe('extentsOverlap', () => {
  it('shares a point, and touching counts', () => {
    expect(extentsOverlap(extent(90, 110), extent(100, 200))).toBe(true);
    expect(extentsOverlap(extent(90, 100), extent(100, 200))).toBe(true);
    expect(extentsOverlap(extent(10, 99), extent(100, 200))).toBe(false);
    expect(extentsOverlap(extent(201, 300), extent(100, 200))).toBe(false);
  });

  it('reaches as far as an open side goes', () => {
    expect(extentsOverlap(extent(500, 600), extent(100, null))).toBe(true);
    expect(extentsOverlap(extent(10, 20), extent(100, null))).toBe(false);
    expect(extentsOverlap(extent(null, 150), extent(100, 200))).toBe(true);
    expect(extentsOverlap(extent(null, 50), extent(100, 200))).toBe(false);
    expect(extentsOverlap(extent(null, null), extent(100, 200))).toBe(true);
  });
});

describe('compareBounds', () => {
  it('orders decimal bounds by value, not as text', () => {
    expect(compareBounds('9', '10')).toBeLessThan(0);
    expect(compareBounds('-5', '-10')).toBeGreaterThan(0);
    expect(compareBounds('1.50', '1.5')).toBe(0);
  });
});
