import { describe, expect, it } from 'vitest';

import { GROUP_MIN } from './aggregate';
import { layoutWeave } from './layout';
import type { BandLayout, PlacedMark, WeaveLayout } from './layout';
import {
  between,
  comparison,
  event,
  exact,
  id,
  note,
  passage,
  weavePassages,
} from './testing/builders';

/** A life, and the events of the weave that take part of it: the Trench is one of its events. */
const life = { n: 1, born: between(-50, -49), died: between(3000, 3001) };
const TRENCH = 200;
const trench = event({ n: TRENCH, title: 'The Battle of the Trench', start: between(1440, 1470) });
/** Surat al-Ahzab 33:9-10, revealed during the Trench. */
const ahzab = passage(300, '33:9-10', { eventNs: [TRENCH] });

const withBands = (
  extra: Parameters<typeof comparison>[0]['events'],
  passages: ReturnType<typeof weavePassages>,
  shown: ('revelation' | 'hadith')[] = ['revelation'],
  notes: Parameters<typeof comparison>[0]['notes'] = {},
): WeaveLayout =>
  layoutWeave(
    comparison({
      lives: [life],
      notes,
      events: extra ?? [],
      parts: (extra ?? []).map((each) => [1, Number(each.id.slice(-12))] as const),
    }),
    new Set(),
    { zoom: 30, bands: { shown, passages } },
  );

const bandOf = (layout: WeaveLayout, name: BandLayout['band'] = 'revelation'): BandLayout => {
  const found = layout.bands.find((band) => band.band === name);
  if (found === undefined) {
    throw new Error(`the layout has no ${name} band`);
  }
  return found;
};

/** What of a mark is its window and the marks of its uncertainty. */
const windowOf = (mark: {
  y0: number;
  y1: number;
  openTop: boolean;
  openBottom: boolean;
  core: unknown;
  hatches: unknown;
  mark: { shape: string; approximate: unknown; pending: unknown };
}) => ({
  y0: mark.y0,
  y1: mark.y1,
  openTop: mark.openTop,
  openBottom: mark.openBottom,
  core: mark.core,
  hatches: mark.hatches,
  shape: mark.mark.shape,
  approximate: mark.mark.approximate,
  pending: mark.mark.pending,
});

const ownMark = (layout: WeaveLayout, n: number): PlacedMark => {
  const found = layout.marks.find((mark) => mark.eventId === id(n));
  if (found === undefined) {
    throw new Error(`event ${String(n)} has no mark`);
  }
  return found;
};

describe('a passage on the band', () => {
  it('is at the event it was revealed during, in the window of the event’s own mark', () => {
    const layout = withBands([trench], weavePassages({ passages: [ahzab], events: [trench] }));
    const [mark, ...rest] = bandOf(layout).marks;
    expect(rest).toEqual([]);
    expect(mark).toMatchObject({ passageId: id(300), eventId: id(TRENCH), reference: '33:9-10' });
    expect(windowOf(mark ?? ({} as never))).toEqual(windowOf(ownMark(layout, TRENCH)));
    expect(mark?.x).toBe(150);
  });

  it('keeps the uncertainty of the event: an open side stays open, a word badge stays a badge', () => {
    const later = event({ n: 201, title: 'After the Trench', start: between(1500, null) });
    const earlier = event({ n: 202, title: 'Before the Trench', start: between(null, 1400) });
    const vague = event({ n: 203, title: 'Around the Trench', start: between(1480, 1500) });
    const around = note({ approximate: [{ endpoint: null, text: 'around the Trench' }] });
    const layout = withBands(
      [later, earlier, vague],
      weavePassages({
        passages: [
          passage(301, '1:1', { eventNs: [201] }),
          passage(302, '1:2', { eventNs: [202] }),
          passage(303, '1:3', { eventNs: [203] }),
        ],
        events: [later, earlier, vague],
        notes: { 203: around },
      }),
      ['revelation'],
      { 203: around },
    );
    const marks = bandOf(layout).marks;
    for (const [passageN, eventN] of [
      [301, 201],
      [302, 202],
      [303, 203],
    ] as const) {
      const mark = marks.find((candidate) => candidate.passageId === id(passageN));
      expect(mark).toBeDefined();
      expect(windowOf(mark ?? ({} as never))).toEqual(windowOf(ownMark(layout, eventN)));
    }
    expect(marks.find((mark) => mark.passageId === id(301))).toMatchObject({
      openBottom: true,
      openTop: false,
      y1: layout.height,
    });
    expect(marks.find((mark) => mark.passageId === id(302))).toMatchObject({
      openTop: true,
      y0: 0,
    });
    expect(marks.find((mark) => mark.passageId === id(303))?.mark.approximate).toHaveLength(1);
  });

  it('is placed over a window the weave’s lives do not reach, which the scale then covers', () => {
    const far = event({ n: 210, title: 'A distant event', start: between(20_000, 20_010) });
    const passages = weavePassages({
      passages: [passage(310, '2:1', { eventNs: [210] })],
      events: [far],
    });
    const off = layoutWeave(comparison({ lives: [life] }), new Set(), { zoom: 30 });
    const on = layoutWeave(comparison({ lives: [life] }), new Set(), {
      zoom: 30,
      bands: { shown: ['revelation'], passages },
    });
    expect(on.height).toBeGreaterThan(off.height);
    const [mark] = bandOf(on).marks;
    expect(mark?.y1).toBeLessThanOrEqual(on.height);
    expect(mark?.y0).toBeGreaterThan(0);
  });

  it('is not placed when the event has no calendar bound: nothing is invented', () => {
    const unknown = event({ n: 220, title: 'Sometime', start: between(null, null) });
    const layout = withBands(
      [],
      weavePassages({ passages: [passage(320, '3:1', { eventNs: [220] })], events: [unknown] }),
    );
    expect(bandOf(layout).marks).toEqual([]);
    expect(bandOf(layout).spans).toEqual([]);
  });

  it('appears once for each event it is tied to', () => {
    const uhud = event({ n: 230, title: 'Uhud', start: between(1000, 1010) });
    const twice = passage(330, '3:121', { eventNs: [230, TRENCH] });
    const layout = withBands(
      [trench, uhud],
      weavePassages({ passages: [twice], events: [trench, uhud] }),
    );
    const marks = bandOf(layout).marks.filter((mark) => mark.passageId === id(330));
    expect(marks.map((mark) => mark.eventId).sort()).toEqual([id(230), id(TRENCH)].sort());
    expect(new Set(marks.map((mark) => mark.key)).size).toBe(2);
    expect(windowOf(marks.find((mark) => mark.eventId === id(230)) ?? ({} as never))).toEqual(
      windowOf(ownMark(layout, 230)),
    );
    expect(windowOf(marks.find((mark) => mark.eventId === id(TRENCH)) ?? ({} as never))).toEqual(
      windowOf(ownMark(layout, TRENCH)),
    );
  });

  it('is on the band of its own kind: the Quran in Revelation, hadith in Hadith', () => {
    const said = passage(340, 'Bukhari 1', { kind: 'hadith', eventNs: [TRENCH] });
    const passages = weavePassages({ passages: [ahzab, said], events: [trench] });
    const layout = withBands([trench], passages, ['revelation', 'hadith']);
    expect(layout.bands.map((band) => band.band)).toEqual(['revelation', 'hadith']);
    expect(bandOf(layout, 'revelation').marks.map((mark) => mark.reference)).toEqual(['33:9-10']);
    expect(bandOf(layout, 'hadith').marks.map((mark) => mark.reference)).toEqual(['Bukhari 1']);
    expect(bandOf(layout, 'hadith').x).toBe(250);
    expect(layout.width).toBe(300);
    // Off by default: no band, no column.
    expect(layoutWeave(comparison({ lives: [life] }), new Set()).bands).toEqual([]);
    expect(withBands([trench], passages, []).width).toBe(100);
  });
});

describe('a passage placed in an era', () => {
  const era = event({
    n: 240,
    title: 'The Medinan period',
    kind: 'duration',
    displayClass: 'period',
    start: between(354, 360),
    end: between(3000, 3010),
  });

  it('is a faint span across the era’s window, and not a point', () => {
    const jumuah = passage(350, '62:9', { eraN: 240 });
    const layout = layoutWeave(comparison({ lives: [life], periods: [era] }), new Set(), {
      zoom: 30,
      bands: {
        shown: ['revelation'],
        passages: weavePassages({ passages: [jumuah], events: [era] }),
      },
    });
    const band = bandOf(layout);
    expect(band.marks).toEqual([]);
    const [span, ...rest] = band.spans;
    expect(rest).toEqual([]);
    const wash = layout.washes.find((each) => each.eventId === id(240));
    expect(span).toMatchObject({
      eventId: id(240),
      name: 'Medinan phase',
      passages: [{ id: id(350), reference: '62:9' }],
    });
    expect(span?.y0).toBe(wash?.y0);
    expect(span?.y1).toBe(wash?.y1);
    expect(span?.hatches).toEqual(wash?.hatches);
  });

  it('gathers the passages of one era in one span', () => {
    const layout = layoutWeave(comparison({ lives: [life], periods: [era] }), new Set(), {
      zoom: 30,
      bands: {
        shown: ['revelation'],
        passages: weavePassages({
          passages: [passage(351, '62:9', { eraN: 240 }), passage(352, '62:10', { eraN: 240 })],
          events: [era],
        }),
      },
    });
    expect(bandOf(layout).spans).toHaveLength(1);
    expect(bandOf(layout).spans[0]?.passages.map((each) => each.reference)).toEqual([
      '62:9',
      '62:10',
    ]);
  });
});

describe('a crowded band', () => {
  /** `count` events of one life in the same stretch, each with a passage revealed during it. */
  const crowd = (count: number) => {
    const events = Array.from({ length: count }, (_, index) =>
      event({ n: 400 + index, title: `Event ${String(index)}`, start: exact(1000 + index) }),
    );
    const passages = events.map((_, index) =>
      passage(500 + index, `9:${String(index + 1)}`, { eventNs: [400 + index] }),
    );
    return layoutWeave(
      comparison({
        lives: [life],
        events,
        parts: events.map((_, index) => [1, 400 + index] as const),
      }),
      new Set(),
      { zoom: 40, bands: { shown: ['revelation'], passages: weavePassages({ passages, events }) } },
    );
  };

  it('is gathered like the lives’ marks are: the same buckets, the same count, the same zoom', () => {
    const layout = crowd(GROUP_MIN + 1);
    const [own] = layout.groups;
    const [gathered] = bandOf(layout).groups;
    expect(own).toBeDefined();
    expect(gathered).toBeDefined();
    expect(gathered).toEqual({ ...own, lane: 0 });
    expect(gathered?.count).toBe(GROUP_MIN + 1);
    expect(bandOf(layout).marks).toEqual([]);
    expect(layout.marks).toEqual([]);
  });

  it('draws every passage on its own when a bucket is not crowded', () => {
    const layout = crowd(GROUP_MIN - 1);
    expect(layout.groups).toEqual([]);
    expect(bandOf(layout).groups).toEqual([]);
    expect(bandOf(layout).marks).toHaveLength(GROUP_MIN - 1);
  });
});
