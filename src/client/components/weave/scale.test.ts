import { describe, expect, it } from 'vitest';

import { EDGE_PADDING, createScale } from './scale';

describe('the time scale', () => {
  const values = ['-42521587200', '-42521500800', '-41000000000', '-40000000000'];

  it('puts the first moment at the padding and the last at the bottom, with whole seconds per pixel', () => {
    const scale = createScale(values);
    expect(scale.first).toBe('-42521587200');
    expect(scale.last).toBe('-40000000000');
    expect(scale.toPx('-42521587200')).toBe(EDGE_PADDING);
    expect(scale.height - EDGE_PADDING).toBeCloseTo(scale.toPx('-40000000000'), 6);
    expect(scale.secondsPerPixel).toBe(1_260_794n);
  });

  it('is one scale for everything: a value is at the same pixel whatever else it was made with', () => {
    const alone = createScale(['-42521587200', '-40000000000']);
    const together = createScale(values);
    for (const value of values) {
      expect(together.toPx(value)).toBe(alone.toPx(value));
    }
  });

  it('keeps order exactly, even for values a float cannot tell apart', () => {
    const scale = createScale(['0', '4000000000000000000000000']);
    expect(scale.toPx('2000000000000000000000001')).toBeGreaterThan(
      scale.toPx('2000000000000000000000000') - 1,
    );
    expect(scale.toPx('1')).toBe(scale.toPx('0'));
    // 10^24 seconds are 2000 pixels, so one pixel is 2 x 10^21 seconds, whatever Number says.
    expect(scale.secondsPerPixel).toBe(2_000_000_000_000_000_000_000n);
    expect(scale.toPx('2000000000000000000000000') - EDGE_PADDING).toBe(1000);
  });

  it('reads a fractional second exactly', () => {
    const scale = createScale(['0.5', '172800.5']);
    expect(scale.first).toBe('0.5');
    expect(scale.toPx('0.5')).toBe(EDGE_PADDING);
    // 172,800 seconds over 2000 pixels rounds up to 87 seconds a pixel: a day is 993.103 pixels.
    expect(scale.secondsPerPixel).toBe(87n);
    expect(scale.toPx('86400.5') - EDGE_PADDING).toBeCloseTo(993.103, 3);
  });

  it('shows a single moment, or none, over a day', () => {
    const one = createScale(['100']);
    expect(one.last).toBe('86500');
    expect(one.height).toBeGreaterThan(2 * EDGE_PADDING);
    expect(createScale([]).first).toBe('0');
    expect(createScale([]).last).toBe('86400');
  });
});
