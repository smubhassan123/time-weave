import { describe, expect, it } from 'vitest';

import { RAMP, driftKeys, pathOf, xAt } from './drift';

const HEIGHT = 1000;

describe('a drifting thread', () => {
  it('stays at home with nothing to meet', () => {
    const keys = driftKeys(50, [], HEIGHT);
    for (const y of [0, 10, 500, HEIGHT]) {
      expect(xAt(keys, y)).toBe(50);
    }
  });

  it('eases to where the others meet, is held there through the event, and goes home after', () => {
    const keys = driftKeys(50, [{ start: 400, end: 420, x: 70 }], HEIGHT);
    expect(xAt(keys, 100)).toBe(50);
    expect(xAt(keys, 400)).toBe(70);
    expect(xAt(keys, 410)).toBe(70);
    expect(xAt(keys, 420)).toBe(70);
    expect(xAt(keys, 400 - RAMP / 2)).toBeGreaterThan(50);
    expect(xAt(keys, 400 - RAMP / 2)).toBeLessThan(70);
    expect(xAt(keys, 420 + RAMP)).toBe(50);
    expect(xAt(keys, 900)).toBe(50);
  });

  it('never jumps: neighbouring pixels are never far apart in x', () => {
    const pulls = [
      { start: 100, end: 110, x: 20 },
      { start: 150, end: 160, x: 80 },
      { start: 158, end: 300, x: 30 },
      { start: 5, end: 8, x: 90 },
    ];
    const keys = driftKeys(50, pulls, HEIGHT);
    let previous = xAt(keys, 0);
    for (let y = 1; y <= HEIGHT; y += 1) {
      const current = xAt(keys, y);
      expect(Math.abs(current - previous)).toBeLessThan(9);
      previous = current;
    }
    // Keyframes only ever go down the page.
    expect(keys.every((key, index) => index === 0 || key.y >= (keys[index - 1]?.y ?? 0))).toBe(
      true,
    );
  });

  it('goes from one event straight to the next when they are too close to part in between', () => {
    const keys = driftKeys(
      50,
      [
        { start: 100, end: 110, x: 20 },
        { start: 130, end: 140, x: 80 },
      ],
      HEIGHT,
    );
    expect(xAt(keys, 110)).toBe(20);
    expect(xAt(keys, 130)).toBe(80);
    expect(xAt(keys, 115)).toBeGreaterThan(20);
    expect(xAt(keys, 115)).toBeLessThan(80);
    expect(xAt(keys, 115)).not.toBe(50);
  });

  it('draws as one path from the top to the bottom, straight where it is not easing', () => {
    expect(pathOf(driftKeys(50, [], HEIGHT))).toBe('M50 0 L50 1000');
    const path = pathOf(driftKeys(50, [{ start: 400, end: 420, x: 70 }], HEIGHT));
    expect(path.startsWith('M50 0')).toBe(true);
    expect(path).toContain('L70 420');
    expect(path.endsWith('L50 1000')).toBe(true);
  });
});
