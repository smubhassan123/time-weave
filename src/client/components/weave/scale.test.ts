import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { ZOOM_MAX } from '@/shared/model';
import {
  ZERO,
  addRational,
  compareRational,
  negateRational,
  parseRational,
  scaleRational,
} from '@/shared/timing';

import { EDGE_PADDING, createScale, secondsPerPixel, viewSpan, zoomToFit } from './scale';

const HIJRA = '-42521587200';
const values = [HIJRA, '-42521500800', '-41000000000', '-40000000000'];

describe('zoom levels', () => {
  it('are whole seconds to a pixel, from the widest view to about a hundred times closer', () => {
    expect(secondsPerPixel(0)).toBe(8_000_000n);
    expect(secondsPerPixel(ZOOM_MAX)).toBe(77_212n);
    for (let level = 1; level <= ZOOM_MAX; level += 1) {
      expect(secondsPerPixel(level)).toBeLessThan(secondsPerPixel(level - 1));
    }
  });

  it('stay inside the levels, and mean the same on every call', () => {
    expect(secondsPerPixel(-3)).toBe(secondsPerPixel(0));
    expect(secondsPerPixel(ZOOM_MAX + 40)).toBe(secondsPerPixel(ZOOM_MAX));
    expect(secondsPerPixel(37)).toBe(secondsPerPixel(37));
  });

  it('fit a stretch of time to a height, and never past the widest view', () => {
    const span = String(3_155_695_200);
    expect(zoomToFit('0', span, 2000)).toBe(zoomToFit('0', span, 2000));
    const level = zoomToFit('0', span, 2000);
    expect(BigInt(span) / secondsPerPixel(level)).toBeLessThanOrEqual(2000n);
    expect(BigInt(span) / secondsPerPixel(level + 1)).toBeGreaterThan(1900n);
    expect(zoomToFit('0', '1', 2000)).toBe(ZOOM_MAX);
    expect(zoomToFit('0', '1000000000000000', 2000)).toBe(0);
  });

  it('name what a screen holds in years from two years up, else in months', () => {
    expect(viewSpan(0, 800)).toEqual({ unit: 'years', count: 203 });
    expect(viewSpan(ZOOM_MAX, 400)).toEqual({ unit: 'months', count: 12 });
    expect(viewSpan(ZOOM_MAX, 800)).toEqual({ unit: 'years', count: 2 });
    expect(viewSpan(ZOOM_MAX, 1)).toEqual({ unit: 'months', count: 1 });
  });
});

describe('the time scale', () => {
  it('puts the first moment at the padding and the last at the bottom', () => {
    const scale = createScale(20, values);
    expect(scale.first).toBe(HIJRA);
    expect(scale.last).toBe('-40000000000');
    expect(scale.toPx(HIJRA)).toBe(EDGE_PADDING);
    expect(scale.height - EDGE_PADDING).toBeCloseTo(scale.toPx('-40000000000'), 6);
    expect(scale.secondsPerPixel).toBe(secondsPerPixel(20));
  });

  it('is one scale for everything: weaving a life in moves no one else’s events in time', () => {
    const alone = createScale(30, [HIJRA, '-40000000000']);
    const together = createScale(30, [...values, '-45000000000', '-30000000000']);
    const gap = (scale: typeof alone) => scale.toPx('-41000000000') - scale.toPx(HIJRA);
    expect(gap(together)).toBeCloseTo(gap(alone), 6);
    expect(together.toPx('-41000000000') - together.toPx('-45000000000')).toBeCloseTo(
      alone.toPx('-41000000000') - alone.toPx('-45000000000'),
      3,
    );
  });

  it('is the same distance for the same time at the same zoom, wherever the weave begins', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: ZOOM_MAX }),
        fc.bigInt({ min: -300_000_000_000n, max: 300_000_000_000n }),
        fc.bigInt({ min: 1n, max: 3_000_000_000n }),
        fc.bigInt({ min: -300_000_000_000n, max: 0n }),
        (zoom, start, length, earlier) => {
          const a = String(start);
          const b = String(start + length);
          const near = createScale(zoom, [a, b]);
          const far = createScale(zoom, [String(start + earlier), a, b]);
          // Positions are rounded to a thousandth of a pixel, so a difference is off by at most two.
          expect(far.toPx(b) - far.toPx(a)).toBeCloseTo(near.toPx(b) - near.toPx(a), 2);
        },
      ),
    );
  });

  it('keeps order exactly, even for values a float cannot tell apart', () => {
    const scale = createScale(0, ['0', '4000000000000000000000000']);
    expect(scale.toPx('2000000000000000000000001')).toBeGreaterThanOrEqual(
      scale.toPx('2000000000000000000000000'),
    );
    expect(scale.toPx('1')).toBe(scale.toPx('0'));
  });

  it('reads a fractional second exactly', () => {
    const scale = createScale(ZOOM_MAX, ['0.5', '172800.5']);
    expect(scale.first).toBe('0.5');
    expect(scale.toPx('0.5')).toBe(EDGE_PADDING);
    // 77,212 seconds to a pixel: a day is 86,400 / 77,212 = 1.119 pixels.
    expect(scale.toPx('86400.5') - EDGE_PADDING).toBeCloseTo(1.119, 3);
  });

  it('shows a single moment, or none, over a day', () => {
    const one = createScale(10, ['100']);
    expect(one.last).toBe('86500');
    expect(one.height).toBeGreaterThan(2 * EDGE_PADDING);
    expect(createScale(10, []).first).toBe('0');
    expect(createScale(10, []).last).toBe('86400');
  });
});

describe('scroll position and time', () => {
  const finiteValue = fc.bigInt({ min: -300_000_000_000n, max: 300_000_000_000n });

  it('map a pixel to a time and back to the same pixel, at every zoom and far from the origin', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: ZOOM_MAX }),
        finiteValue,
        fc.integer({ min: 0, max: 4_000_000_000 }),
        (zoom, start, milliPixels) => {
          const scale = createScale(zoom, [String(start), String(start + 86_400n * 400n)]);
          const pixels = milliPixels / 1000;
          expect(scale.toPx(scale.atPx(pixels))).toBe(pixels);
        },
      ),
    );
  });

  it('map a time to a pixel and back to a time no more than a thousandth of a pixel earlier', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: ZOOM_MAX }),
        finiteValue,
        fc.bigInt({ min: 0n, max: 10_000_000_000n }),
        (zoom, start, offset) => {
          const scale = createScale(zoom, [String(start), String(start + 10_000_000_000n)]);
          const time = String(start + offset);
          const gap = addRational(
            parseRational(time),
            negateRational(parseRational(scale.atPx(scale.toPx(time)))),
          );
          expect(compareRational(gap, ZERO)).toBeGreaterThanOrEqual(0);
          // A thousandth of a pixel is `secondsPerPixel / 1000` seconds.
          expect(
            compareRational(
              scaleRational(gap, 1000n),
              parseRational(String(scale.secondsPerPixel)),
            ),
          ).toBe(-1);
        },
      ),
    );
  });

  it('do not drift when a position is read again and again', () => {
    const scale = createScale(60, ['-42521587200', '-40000000000']);
    let pixels = 12345.678;
    for (let step = 0; step < 1000; step += 1) {
      pixels = scale.toPx(scale.atPx(pixels));
    }
    expect(pixels).toBe(12345.678);
  });
});
