import { describe, expect, it } from 'vitest';

import { xAt } from './drift';
import { STITCH_SPACING, layoutWeave, LANE_UNITS } from './layout';
import type { PlacedMark, WeaveLayout } from './layout';
import { between, comparison, day, event, exact, id, note } from './testing/builders';

const A = 1;
const B = 2;
const C = 3;

const lives = [
  { n: A, born: between(-50, -49), died: between(440, 470) },
  { n: B, born: between(-40, -39), died: between(460, 461) },
  { n: C, born: between(-30, -10), died: between(470, null) },
];

/** One event of each state the engine can resolve, taken part in by some of the three lives. */
const world = comparison({
  lives,
  events: [
    event({ n: 10, title: 'Known day', start: exact(100) }),
    event({ n: 11, title: 'A shared window', start: between(190, 215) }),
    event({ n: 12, title: 'Shared by all three', start: exact(300) }),
    event({ n: 13, title: 'After', start: between(400, null) }),
    event({ n: 14, title: 'Before', start: between(null, 50) }),
    event({ n: 15, title: 'Month', start: between(30, 60) }),
    event({
      n: 16,
      title: 'Tenure',
      kind: 'duration',
      displayClass: 'tenure',
      start: between(120, 140),
      end: between(160, 180),
    }),
  ],
  periods: [
    event({
      n: 20,
      title: 'A period',
      kind: 'duration',
      displayClass: 'period',
      start: between(0, 1),
      end: between(354, 360),
    }),
  ],
  parts: [
    [A, 10],
    [A, 11],
    [B, 11],
    [A, 12],
    [B, 12],
    [C, 12],
    [C, 13],
    [B, 14],
    [B, 15],
    [A, 16, 'Caliph'],
  ],
  notes: { 15: note({ precision: 'month' }) },
});

const layout = layoutWeave(world, new Set());
const marksOf = (n: number): PlacedMark[] =>
  layout.marks.filter((placed) => placed.eventId === id(n));
const only = (n: number): PlacedMark => {
  const found = marksOf(n)[0];
  if (found === undefined) {
    throw new Error(`event ${String(n)} is not drawn`);
  }
  return found;
};

describe('the mark of every event on the canvas', () => {
  it('is the design’s mark for the state the engine resolved', () => {
    expect(only(10).mark.shape).toBe('known-day');
    expect(only(11).mark.shape).toBe('between');
    expect(only(13).mark.shape).toBe('after');
    expect(only(14).mark.shape).toBe('before');
    expect(only(15).mark.shape).toBe('known-period');
    expect(only(16).mark.shape).toBe('uncertain-span');
    expect(layout.washes.map((wash) => wash.mark.shape)).toEqual(['period']);
  });

  it('draws the lifespans as threads, frayed where birth or death is a wide window', () => {
    const [a, b, c] = layout.lanes.map((lane) => lane.thread);
    expect(a?.mark).toMatchObject({ shape: 'life', frayedStart: false, frayedEnd: true });
    expect(b?.mark).toMatchObject({ shape: 'life', frayedStart: false, frayedEnd: false });
    // C's death has no upper bound: it stays open to the bottom, and nothing is certain at the end.
    expect(c?.mark).toMatchObject({ frayedStart: true, frayedEnd: true });
    expect(c?.openBottom).toBe(true);
    expect(c?.openTop).toBe(false);
  });

  it('draws a life that goes on with no end, and not frayed there', () => {
    const going = layoutWeave(world, new Set([id(C)]));
    expect(going.lanes[2]?.thread?.mark).toMatchObject({ shape: 'continues', frayedEnd: false });
    expect(going.lanes[2]?.thread?.openBottom).toBe(true);
  });

  it('leaves out an event that has no calendar bound, and a life with no dates has no thread', () => {
    const undated = comparison({
      lives: [{ n: A, born: between(null, null), died: between(null, null) }],
      events: [event({ n: 10, start: between(null, null) })],
      parts: [[A, 10]],
    });
    const empty = layoutWeave(undated, new Set());
    expect(empty.marks).toEqual([]);
    expect(empty.lanes[0]?.thread).toBeNull();
  });
});

describe('the one time scale', () => {
  it('puts an event at the same pixels in every thread, and later events lower', () => {
    const [left, right] = marksOf(11);
    expect(left).toBeDefined();
    expect([left?.y0, left?.y1]).toEqual([right?.y0, right?.y1]);
    const order = [10, 11, 12, 13].map((n) => only(n).y0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('places every mark exactly where the scale puts its window', () => {
    const { toPx } = layout.scale;
    expect(only(10).y0).toBeLessThanOrEqual(toPx(day(100)));
    expect(only(10).y1).toBeGreaterThanOrEqual(toPx(day(100)));
    expect(only(15).y0).toBe(toPx(day(30)));
    expect(only(15).y1).toBe(toPx(day(60)));
    // The ticks are on the same scale.
    for (const tick of layout.ticks) {
      expect(tick.y).toBe(toPx(tick.value));
    }
  });

  it('draws the same selection in the same way, and the lives in the order selected', () => {
    const again = layoutWeave(world, new Set());
    expect({ ...again, scale: undefined }).toEqual({ ...layout, scale: undefined });
    expect(layout.lanes.map((lane) => lane.entityId)).toEqual([id(A), id(B), id(C)]);
    expect(layout.lanes.map((lane) => lane.pigment)).toEqual([1, 2, 3]);
    expect(layout.width).toBe(3 * LANE_UNITS);
  });

  it('cycles the seven pigments', () => {
    const eight = comparison({
      lives: Array.from({ length: 8 }, (_, index) => ({
        n: index + 1,
        born: between(0, 1),
        died: between(10, 11),
      })),
    });
    expect(layoutWeave(eight, new Set()).lanes.map((lane) => lane.pigment)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 1,
    ]);
  });

  it('gives each calendar its own ticks, in its own words', () => {
    expect(layout.ticks.length).toBeGreaterThan(2);
    const [ce, ah] = [
      layout.ticks.filter((tick) => tick.calendar === 'ce'),
      layout.ticks.filter((tick) => tick.calendar === 'ah'),
    ];
    expect(ce.length).toBeGreaterThan(1);
    expect(ah.length).toBeGreaterThan(1);
    expect(ce.every((tick) => /CE|BCE/.test(tick.label))).toBe(true);
    expect(ah.every((tick) => tick.label.endsWith('AH'))).toBe(true);
  });
});

describe('an uncertain mark', () => {
  it('stretches over its whole window, with no midpoint', () => {
    const { toPx } = layout.scale;
    const shared = only(11);
    expect(shared.y0).toBeLessThanOrEqual(toPx(day(190)));
    expect(shared.y1).toBeGreaterThanOrEqual(toPx(day(215)));
    expect(Object.keys(shared).filter((key) => /mid|center|centre|point/i.test(key))).toEqual([]);
    const month = only(15);
    expect(month.y1 - month.y0).toBeCloseTo(toPx(day(60)) - toPx(day(30)), 6);
  });

  it('runs an open side to the edge of the canvas, and says so', () => {
    expect(only(13)).toMatchObject({ openBottom: true, openTop: false, y1: layout.height });
    expect(only(14)).toMatchObject({ openTop: true, openBottom: false, y0: 0 });
  });

  it('is solid where the duration is certain and hatched where it might be', () => {
    const { toPx } = layout.scale;
    const tenure = only(16);
    expect(tenure.core).toEqual({ y0: toPx(day(140)), y1: toPx(day(160)) });
    expect(tenure.hatches).toEqual([
      { y0: toPx(day(120)), y1: toPx(day(140)) },
      { y0: toPx(day(160)), y1: toPx(day(180)) },
    ]);
  });

  it('draws a duration with no certain part all hatched, and never makes up a core', () => {
    const open = comparison({
      lives,
      events: [
        event({
          n: 30,
          kind: 'duration',
          displayClass: 'tenure',
          start: between(100, 200),
          end: between(150, 260),
        }),
      ],
      parts: [[A, 30]],
    });
    const [placed] = layoutWeave(open, new Set()).marks;
    expect(placed?.core).toBeNull();
    expect(placed?.hatches).toHaveLength(1);
  });

  it('washes a period behind every lane, hatched at the edges that are not certain', () => {
    const [wash] = layout.washes;
    const { toPx } = layout.scale;
    expect(wash?.y0).toBe(toPx(day(0)));
    expect(wash?.y1).toBe(toPx(day(360)));
    expect(wash?.core).toEqual({ y0: toPx(day(1)), y1: toPx(day(354)) });
    expect(wash?.hatches).toHaveLength(2);
  });
});

describe('a shared event', () => {
  it('has one stitch that joins every participating thread, across its whole window', () => {
    const stitches = layout.stitches.filter((stitch) => stitch.eventId === id(12));
    expect(stitches).toHaveLength(1);
    const beads = marksOf(12);
    expect(beads.map((bead) => bead.laneIndex)).toEqual([0, 1, 2]);
    const [stitch] = stitches;
    for (const bead of beads) {
      expect(stitch?.x0).toBeLessThanOrEqual(bead.x);
      expect(stitch?.x1).toBeGreaterThanOrEqual(bead.x);
      expect(bead.sharedWith).toEqual([0, 1, 2]);
    }
    expect(stitch?.shape).toBe('known-day');
    // Two lives share the other event, and nobody else does.
    expect(layout.stitches.map((entry) => entry.eventId).sort()).toEqual([id(11), id(12)].sort());
  });

  it('stretches a stitch over the whole window of an uncertain event, never a line at its middle', () => {
    const { toPx } = layout.scale;
    const stitch = layout.stitches.find((entry) => entry.eventId === id(11));
    expect(stitch?.shape).toBe('between');
    expect(stitch?.y0).toBeLessThanOrEqual(toPx(day(190)));
    expect(stitch?.y1).toBeGreaterThanOrEqual(toPx(day(215)));
  });

  it('draws the threads together there, side by side, and apart again after', () => {
    const [a, b, c] = layout.lanes;
    const beads = marksOf(12);
    const xs = beads.map((bead) => bead.x);
    expect(xs[1]).toBeCloseTo((xs[0] ?? 0) + STITCH_SPACING, 6);
    expect(xs[2]).toBeCloseTo((xs[1] ?? 0) + STITCH_SPACING, 6);
    // Each bead is on its own thread.
    for (const [lane, bead] of [a, b, c].map((lane, index) => [lane, beads[index]] as const)) {
      expect(xAt(lane?.keys ?? [], (bead?.y0 ?? 0) / 2 + (bead?.y1 ?? 0) / 2)).toBe(bead?.x);
    }
    // Far from any shared event, a thread is at home.
    for (const lane of layout.lanes) {
      expect(xAt(lane.keys, layout.height)).toBe(lane.home);
      expect(xAt(lane.keys, 0)).toBe(lane.home);
    }
  });

  it('is not a shared moment for an event only one of the lives takes part in', () => {
    expect(marksOf(10)[0]?.sharedWith).toEqual([0]);
    expect(layout.stitches.some((stitch) => stitch.eventId === id(10))).toBe(false);
  });

  it('keeps each life’s role in the event, and the title once', () => {
    expect(marksOf(16)[0]?.roleLabel).toBe('Caliph');
    expect(layout.labels.filter((label) => label.eventId === id(12))).toHaveLength(1);
  });
});

describe('the labels', () => {
  it('are placed beside their bead, and one that has no room is left out, never moved far from it', () => {
    const crowded = comparison({
      lives: [lives[0] ?? { n: A, born: between(0, 1), died: between(9, 10) }],
      events: Array.from({ length: 30 }, (_, index) =>
        event({ n: 100 + index, start: exact(100 + index) }),
      ),
      parts: Array.from({ length: 30 }, (_, index) => [A, 100 + index] as const),
    });
    const dense = layoutWeave(crowded, new Set());
    expect(dense.marks).toHaveLength(30);
    expect(dense.labels.length).toBeGreaterThan(0);
    expect(dense.labels.length).toBeLessThan(30);
    for (const label of dense.labels) {
      const bead = dense.marks.find((placed) => placed.eventId === label.eventId);
      expect(label.y - ((bead?.y0 ?? 0) + (bead?.y1 ?? 0)) / 2).toBeLessThanOrEqual(50);
    }
    const ys = dense.labels.map((label) => label.y);
    expect(ys.every((y, index) => index === 0 || y - (ys[index - 1] ?? 0) >= 24)).toBe(true);
  });
});

describe('zoom', () => {
  const zoomed = (zoom: number) => layoutWeave(world, new Set(), { zoom });
  const ofCalendar = (weave: WeaveLayout, calendar: 'ce' | 'ah') =>
    weave.ticks.filter((tick) => tick.calendar === calendar);

  it('moves no one’s events relative to time when a life is woven in', () => {
    const [first, ...rest] = lives;
    if (first === undefined) {
      throw new Error('no lives');
    }
    const one = layoutWeave(
      comparison({
        lives: [first],
        events: world.events.slice(3),
        parts: [
          [A, 10],
          [A, 12],
        ],
      }),
      new Set(),
      { zoom: 30 },
    );
    const all = layoutWeave(world, new Set(), { zoom: 30 });
    expect(rest.length).toBe(2);
    const gap = (weave: WeaveLayout) =>
      (weave.marks.find((mark) => mark.eventId === id(12))?.y0 ?? 0) -
      (weave.marks.find((mark) => mark.eventId === id(10))?.y0 ?? 0);
    expect(gap(one)).toBeCloseTo(gap(all), 2);
    expect(one.scale.secondsPerPixel).toBe(all.scale.secondsPerPixel);
  });

  it('keeps the scale and every position when only shared moments are drawn', () => {
    const shared = layoutWeave(world, new Set(), { zoom: 40, sharedOnly: true });
    const all = layoutWeave(world, new Set(), { zoom: 40 });
    expect(shared.height).toBe(all.height);
    expect(shared.marks.map((mark) => mark.eventId)).toEqual(
      all.marks.filter((mark) => mark.sharedWith.length > 1).map((mark) => mark.eventId),
    );
    expect(shared.marks.every((mark) => mark.sharedWith.length > 1)).toBe(true);
    const council = (weave: WeaveLayout) => weave.marks.find((mark) => mark.eventId === id(11));
    expect(council(shared)?.y0).toBe(council(all)?.y0);
  });

  it('picks finer ticks as the view closes in: years, then months, in both calendars', () => {
    const far = zoomed(0);
    const near = zoomed(100);
    expect(far.zoom).toBe(0);
    expect(near.zoom).toBe(100);
    // Zoomed out, a stretch of a year or two has a tick or none; zoomed in there are many.
    expect(near.ticks.length).toBeGreaterThan(far.ticks.length);
    expect(ofCalendar(near, 'ce').every((tick) => /^[A-Z][a-z]+ \d+ CE$/.test(tick.label))).toBe(
      true,
    );
    expect(ofCalendar(near, 'ah').every((tick) => /^\S+( \S+)? \d+ AH$/.test(tick.label))).toBe(
      true,
    );
    expect(ofCalendar(near, 'ah').map((tick) => tick.label)).toContain('Muḥarram 2 AH');
    for (const weave of [far, zoomed(40), near]) {
      for (const calendar of ['ce', 'ah'] as const) {
        const ys = ofCalendar(weave, calendar).map((tick) => tick.y);
        ys.slice(1).forEach((y, index) => {
          expect(y - (ys[index] ?? 0)).toBeGreaterThanOrEqual(17);
        });
      }
    }
  });

  it('says what each life did on a label only when zoomed in far enough', () => {
    const labelOf = (weave: WeaveLayout) => weave.labels.find((label) => label.eventId === id(12));
    expect(labelOf(zoomed(100))?.roles.map((part) => part.laneIndex)).toEqual([0, 1, 2]);
    expect(labelOf(zoomed(20))?.roles).toEqual([]);
  });

  it('tells a mark what every life did in it', () => {
    expect(only(12).parts).toEqual([
      { laneIndex: 0, role: 'Participant', headline: null },
      { laneIndex: 1, role: 'Participant', headline: null },
      { laneIndex: 2, role: 'Participant', headline: null },
    ]);
  });
});

describe('merged mode', () => {
  const merged = layoutWeave(world, new Set(), { mode: 'merged' });

  it('draws one stream: one mark for each event, no threads, no stitches', () => {
    expect(merged.merged).toBe(true);
    expect(merged.width).toBe(LANE_UNITS);
    expect(merged.lanes.map((lane) => lane.thread)).toEqual([null, null, null]);
    expect(merged.stitches).toEqual([]);
    const ids = merged.marks.map((mark) => mark.eventId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBe(new Set(layout.marks.map((mark) => mark.eventId)).size);
    expect(merged.marks.every((mark) => mark.x === LANE_UNITS / 2)).toBe(true);
  });

  it('keeps who took part, and puts every event at the same place in time as lanes does', () => {
    const shared = merged.marks.find((mark) => mark.eventId === id(12));
    expect(shared?.sharedWith).toEqual([0, 1, 2]);
    expect(shared?.y0).toBe(only(12).y0);
    expect(merged.height).toBe(layout.height);
  });
});
