import { describe, expect, it } from 'vitest';

import { layoutWeave } from './layout';
import { WINDOW_HEIGHT } from './scale';
import { between, comparison, event, exact, id } from './testing/builders';
import { nearView, visibleSlice } from './virtual';

/** Sixty events a hundred days apart, each with a wash, so every part of a layout has far-off members. */
const events = Array.from({ length: 60 }, (_, index) =>
  event({ n: 100 + index, title: `Event ${String(index)}`, start: exact(index * 100) }),
);
const world = comparison({
  lives: [
    { n: 1, born: between(-50, -49), died: between(6000, 6001) },
    { n: 2, born: between(-50, -49), died: between(6000, 6001) },
  ],
  events,
  parts: events.map((_, index) => [index % 3 === 0 ? 2 : 1, 100 + index] as const),
  periods: [
    event({
      n: 20,
      kind: 'duration',
      displayClass: 'period',
      start: between(0, 1),
      end: between(100, 110),
    }),
  ],
});
const layout = layoutWeave(world, new Set(), { zoom: 100 });
const view = { top: layout.height / 2, bottom: layout.height / 2 + 300 };
const none = new Set<string>();

describe('what is drawn of a weave', () => {
  it('is only what is in the view and a screen each side of it', () => {
    const slice = visibleSlice(layout, view, none);
    expect(slice.marks.length).toBeGreaterThan(0);
    expect(slice.marks.length).toBeLessThan(layout.marks.length);
    for (const mark of slice.marks) {
      expect(mark.y1).toBeGreaterThanOrEqual(view.top - WINDOW_HEIGHT);
      expect(mark.y0).toBeLessThanOrEqual(view.bottom + WINDOW_HEIGHT);
    }
    // Everything in the view itself is there.
    const inView = layout.marks.filter((mark) => mark.y0 <= view.bottom && mark.y1 >= view.top);
    expect(inView.length).toBeGreaterThan(0);
    expect(inView.every((mark) => slice.marks.includes(mark))).toBe(true);
    for (const tick of slice.ticks) {
      expect(tick.y).toBeGreaterThanOrEqual(view.top - WINDOW_HEIGHT);
      expect(tick.y).toBeLessThanOrEqual(view.bottom + WINDOW_HEIGHT);
    }
    expect(slice.ticks.length).toBeLessThan(layout.ticks.length);
    expect(slice.labels.length).toBeLessThan(layout.labels.length);
  });

  it('draws the whole weave when the view is not measured yet', () => {
    expect(visibleSlice(layout, null, none)).toBe(layout);
  });

  it('always draws the marks of the events kept, wherever they are', () => {
    const far = id(100 + 59);
    expect(visibleSlice(layout, view, none).marks.map((mark) => mark.eventId)).not.toContain(far);
    const kept = visibleSlice(layout, view, new Set([far]));
    expect(kept.marks.map((mark) => mark.eventId)).toContain(far);
    expect(kept.labels.map((label) => label.eventId)).toContain(far);
  });

  it('draws a wash that runs through the view, though it starts above it', () => {
    const wash = layout.washes[0];
    expect(wash).toBeDefined();
    const inside = { top: (wash?.y0 ?? 0) + 5, bottom: (wash?.y0 ?? 0) + 10 };
    expect(visibleSlice(layout, inside, none).washes).toHaveLength(1);
  });
});

describe('what is near a view', () => {
  it('is a screen of canvas, or the view’s own height when that is more, above and below it', () => {
    const near = nearView({ top: 5000, bottom: 5300 });
    expect(near({ y0: 5000 - WINDOW_HEIGHT, y1: 5000 - WINDOW_HEIGHT })).toBe(true);
    expect(near({ y0: 5300 + WINDOW_HEIGHT, y1: 5300 + WINDOW_HEIGHT })).toBe(true);
    expect(near({ y0: 5000 - WINDOW_HEIGHT - 1, y1: 5000 - WINDOW_HEIGHT - 1 })).toBe(false);
    expect(near({ y0: 5300 + WINDOW_HEIGHT + 1, y1: 5300 + WINDOW_HEIGHT + 1 })).toBe(false);
    // A range that starts above and runs into the margin is near.
    expect(near({ y0: 0, y1: 5000 })).toBe(true);
    const tall = nearView({ top: 0, bottom: 3 * WINDOW_HEIGHT });
    expect(tall({ y0: 6 * WINDOW_HEIGHT, y1: 6 * WINDOW_HEIGHT })).toBe(true);
    expect(tall({ y0: 6 * WINDOW_HEIGHT + 1, y1: 6 * WINDOW_HEIGHT + 1 })).toBe(false);
  });

  it('is everything when the view is not measured yet', () => {
    expect(nearView(null)({ y0: 1e9, y1: 1e9 })).toBe(true);
  });
});
