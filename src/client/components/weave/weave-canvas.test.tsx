import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import { layoutWeave } from './layout';
import type { WeaveLayout } from './layout';
import { MARK_SHAPES } from './marks';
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
import { WeaveCanvas, ZoomNote } from './weave-canvas';
import type { WeaveCanvasProps } from './weave-canvas';
import { LEGEND_KEYS, WeaveLegend, legendKeysOf } from './weave-legend';
import type { WeaveLifeView } from './weave-names';

const A = 1;
const B = 2;
const C = 3;

const lives: WeaveLifeView[] = [
  {
    id: id(A),
    name: 'ʿAlī',
    arabic: 'علي',
    honorific: undefined,
    lifespan: { ah: '23 BH – 40 AH', ce: '600 – 661 CE' },
    undated: 2,
    readHref: `/r/1/lives/${id(A)}/read`,
    removeHref: `/r/1/weave?entities=${id(B)},${id(C)}&mode=lanes`,
  },
  {
    id: id(B),
    name: 'Abu Bakr',
    arabic: undefined,
    honorific: undefined,
    lifespan: null,
    undated: 0,
    readHref: '/r/1/lives/x/read',
    removeHref: null,
  },
  {
    id: id(C),
    name: 'The Tribe',
    arabic: undefined,
    honorific: undefined,
    lifespan: null,
    undated: 0,
    readHref: '/r/1/lives/x/read',
    removeHref: null,
  },
];

const quiet: WeaveLifeView = {
  id: id(A),
  name: 'Umm',
  arabic: undefined,
  honorific: undefined,
  lifespan: null,
  undated: 0,
  readHref: '/r/1/lives/x/read',
  removeHref: null,
};

const world = comparison({
  lives: [
    { n: A, born: between(-50, -49), died: between(440, 470) },
    { n: B, born: between(-40, -39), died: between(460, 461) },
    { n: C, born: between(-30, -10), died: between(470, null) },
  ],
  events: [
    event({ n: 10, title: 'The meeting', start: exact(100) }),
    event({ n: 11, title: 'The council', start: between(190, 215) }),
    event({ n: 12, title: 'The return', start: between(400, null) }),
    event({ n: 13, title: 'The warning', start: between(null, 50) }),
    event({
      n: 14,
      title: 'The office',
      kind: 'duration',
      displayClass: 'tenure',
      start: between(120, 140),
      end: between(160, 180),
    }),
    event({ n: 15, title: 'The treaty', start: between(300, 340) }),
    event({ n: 16, title: 'The oath', start: between(250, 260) }),
  ],
  periods: [
    event({
      n: 20,
      title: 'The first age',
      kind: 'duration',
      displayClass: 'period',
      start: between(0, 1),
      end: between(354, 360),
    }),
  ],
  parts: [
    [A, 10, 'Host'],
    [B, 10, 'Guest'],
    [A, 11],
    [C, 11],
    [B, 12],
    [C, 13],
    [A, 14],
    [A, 15],
    [C, 16],
  ],
  notes: {
    15: note({ approximate: [{ endpoint: null, text: 'around 625' }] }),
    16: note({ pending: [{ endpoint: null, text: '3 Rabīʿ I, year of the elephant' }] }),
  },
});

const none = () => undefined;
const canvasOf = (
  weave: WeaveLayout,
  people: readonly WeaveLifeView[],
  extra: Partial<WeaveCanvasProps> = {},
) =>
  renderToStaticMarkup(
    <>
      <WeaveCanvas
        release={3}
        layout={weave}
        lives={people}
        hrefOf={({ eventId }) => `/r/1/lives/x/read/${eventId}`}
        focus={null}
        currentEventId={null}
        passageEvents={new Set()}
        crossing={new Map()}
        lineYear={null}
        planeRef={null}
        lineRef={null}
        onFocus={none}
        onActivate={none}
        scrollerRef={null}
        onScroll={none}
        view={null}
        keep={new Set()}
        onGroup={none}
        newEventHref={null}
        underCrowd={null}
        {...extra}
      />
      <ZoomNote layout={weave} listHref="/r/3/weave?view=list" />
      <WeaveLegend
        layout={weave}
        lives={people}
        tagged={(extra.passageEvents ?? new Set<string>()).size > 0}
      />
    </>,
  );

const layout = layoutWeave(world, new Set([id(C)]));
const html = canvasOf(layout, lives);
const canvas = html.slice(0, html.indexOf(strings.weave.legend.heading));
const count = (name: string, text = canvas) =>
  [...text.matchAll(new RegExp(`class="[^"]*\\b_${name}_[0-9a-f]+`, 'g'))].length;
const ISOLATE = /<bdi lang="ar" dir="rtl"[^>]*>([^<]*)<\/bdi>/g;

describe('the weave canvas', () => {
  it('has a head for each life with its name, its years, and how many events have no date', () => {
    expect(count('head')).toBe(3);
    expect(canvas).toContain('<span class="date-ah">23 BH – 40 AH</span>');
    expect(canvas).toContain(strings.weave.noDates);
    expect(canvas).toContain('2 undated');
    expect(canvas).toContain('2 events with no date');
  });

  it('links the "undated" chip of a life to the page of its undated events', () => {
    expect(canvas).toMatch(
      new RegExp(`<a [^>]*href="/r/3/lives/${id(A)}/undated"[^>]*>2 undated</a>`),
    );
    // A life with no undated events has no chip, so no link to an empty page.
    expect(canvas).not.toContain(`/lives/${id(B)}/undated`);
  });

  it('isolates the Arabic of a name', () => {
    expect([...html.matchAll(ISOLATE)].map((match) => match[1])).toContain('علي');
  });

  it('draws one stitch for a shared event, however many lives took part', () => {
    expect(count('stitch')).toBe(2); // the meeting (a line) and the council (a band)
    expect(count('stitchBand')).toBe(1);
    expect(count('shared')).toBe(4); // a shared ring on the mark of every life that took part
  });

  it('shows no midpoint: an uncertain bead has no inner part, and an open side has a chevron', () => {
    const lis = [...canvas.matchAll(/<li class="[^"]*_between_[^"]*"[^>]*>(.*?)<\/li>/g)];
    expect(lis.length).toBeGreaterThan(0);
    for (const [, inner] of lis) {
      expect(inner).not.toMatch(/_hatch_|_core_/);
    }
    expect(canvas).toMatch(/_after_[0-9a-f]+[^"]*_openBottom_/);
    expect(canvas).toMatch(/_before_[0-9a-f]+[^"]*_openTop_/);
  });

  it('hatches a span only where it might be, and draws one wash for the period', () => {
    expect(count('wash')).toBe(1);
    expect(canvas).toContain('The first age');
  });

  it('says each mark in words for a reader who cannot see it, in both calendars', () => {
    expect(canvas).toMatch(/<span class="visually-hidden">[^<]*<[^]*The meeting\./);
    expect(canvas).toContain('Guest');
    expect(canvas).toContain('Shared with');
    expect(canvas).toContain(strings.weave.open.later);
    expect(canvas).toContain(strings.weave.open.earlier);
    expect(canvas).toContain('class="date-ah"');
    expect(canvas).toContain('class="date-ce"');
    // The approximate and pending badges carry the source's own words, not colour alone.
    expect(canvas).toContain('around 625');
    expect(canvas).toContain('3 Rabīʿ I, year of the elephant');
    expect(count('pendingBadge')).toBe(1);
  });

  it('lists only the marks that are on the canvas in the legend, and says what CE means', () => {
    const legend = html.slice(html.indexOf(strings.weave.legend.heading));
    expect(legend).toContain(strings.weave.legend.items['known-day'].name);
    expect(legend).toContain(strings.weave.legend.items.approximate.name);
    expect(legend).toContain(strings.weave.legend.items.pending.name);
    expect(legend).not.toContain(strings.weave.legend.items['known-period'].name);
    expect(legend).toContain('Julian before 15 October 1582');
  });

  it('says so, and has no legend, when no life has a dated event', () => {
    const empty = layoutWeave(
      comparison({
        lives: [{ n: A, born: between(null, null), died: between(null, null) }],
      }),
      new Set(),
    );
    const out = canvasOf(empty, [quiet]);
    expect(out).toContain(strings.weave.empty);
    expect(out).not.toContain(strings.weave.legend.heading);
  });
});

describe('the weave canvas, interactive', () => {
  it('makes every mark a link that reads that life at the event, in the order a reader walks', () => {
    const links = [...canvas.matchAll(/<a href="(\/r\/1\/lives\/x\/read\/[^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(links).toHaveLength(layout.marks.length);
    expect(links[0]).toBe(`/r/1/lives/x/read/${id(13)}`);
  });

  it('links each life’s name to reading that life, and offers a button to remove it', () => {
    expect(canvas).toContain(`href="/r/1/lives/${id(A)}/read"`);
    expect(canvas).toContain(`href="/r/1/weave?entities=${id(B)},${id(C)}&amp;mode=lanes"`);
    expect(canvas).toContain('Remove ʿAlī from this weave');
    expect(count('remove')).toBe(1);
  });

  it('shows a button to write a new event only when it is given where, for the author', () => {
    expect(canvas).not.toContain(strings.weave.lane.newEvent);
    const author = canvasOf(layout, lives, {
      newEventHref: (lifeId) => `/author/events/new?with=${lifeId}`,
    });
    expect(author).toContain(`href="/author/events/new?with=${lives[0]?.id ?? ''}"`);
    expect(author.split(strings.weave.lane.newEvent)).toHaveLength(lives.length + 1);
  });

  it('shows the preview of the mark in focus, with its date in both calendars and each life’s part', () => {
    const shared = layout.marks.find((mark) => mark.eventId === id(11));
    expect(shared).toBeDefined();
    const out = canvasOf(layout, lives, {
      focus: { eventId: id(11), laneIndex: shared?.laneIndex ?? 0 },
    });
    const preview = out.slice(out.indexOf('_preview_'));
    expect(preview).toContain('The council');
    expect(preview).toContain('class="date-ah"');
    expect(preview).toContain('class="date-ce"');
    expect(preview).toContain(strings.weave.preview.read);
    expect(canvas).not.toContain('_preview_');
  });

  it('marks the event the weave was opened at, in words as well as with a ring', () => {
    const out = canvasOf(layout, lives, { currentEventId: id(10) });
    expect(count('current', out)).toBe(
      layout.marks.filter((mark) => mark.eventId === id(10)).length,
    );
    expect(out).toContain(strings.weave.current);
  });

  it('gives each calendar its own ticks', () => {
    expect(count('tickCe')).toBeGreaterThan(0);
    expect(count('tickAh')).toBeGreaterThan(0);
  });

  it('says what each life did on a label, once zoomed in far enough', () => {
    const near = layoutWeave(world, new Set(), { zoom: 100 });
    const out = canvasOf(near, lives);
    expect(count('labelParts', out)).toBeGreaterThan(0);
    expect(out).toContain('Guest');
    expect(count('labelParts', canvasOf(layoutWeave(world, new Set(), { zoom: 20 }), lives))).toBe(
      0,
    );
  });

  it('draws one stream in merged mode: one mark for each event, with a dot for each life in it', () => {
    const merged = layoutWeave(world, new Set(), { mode: 'merged' });
    const out = canvasOf(merged, lives);
    expect(merged.marks.map((mark) => mark.eventId)).toEqual([
      ...new Set(merged.marks.map((mark) => mark.eventId)),
    ]);
    expect(count('stitch', out)).toBe(0);
    expect(count('solid', out)).toBe(0);
    expect(count('badges', out)).toBe(merged.marks.length);
    expect(out).toContain('Shared with ʿAlī, Abu Bakr');
  });
});

describe('the reading line', () => {
  const crossing = new Map<string, 'definitely' | 'possibly'>([
    [id(10), 'definitely'],
    [id(11), 'possibly'],
  ]);
  const lit = canvasOf(layout, lives, { crossing, lineYear: { ah: '5 AH', ce: '626 CE' } });

  it('lights up the marks that cross it: for certain, or dashed and in words as possibly', () => {
    expect(count('onLine', lit)).toBe(2); // the meeting is shared by two lives
    expect(count('maybeOnLine', lit)).toBe(2);
    expect(lit).toContain('On the reading line.');
    expect(lit).toContain('Possibly on the reading line.');
    expect(count('onLine')).toBe(0);
  });

  it('draws the line over the weave with the year it is on, and none when nothing is drawn', () => {
    expect(count('line', lit)).toBe(1);
    expect(lit).toContain('<span class="date-ah">5 AH</span>');
    expect(count('line')).toBe(1);
    expect(count('linePill')).toBe(0);
    const empty = canvasOf(layoutWeave(comparison({ lives: [] }), new Set()), []);
    expect(count('line', empty)).toBe(0);
  });
});

describe('the legend', () => {
  it('has an entry for every mark of the design, and words for each', () => {
    for (const shape of MARK_SHAPES) {
      expect(LEGEND_KEYS).toContain(shape);
    }
    for (const key of ['shared', 'approximate', 'pending']) {
      expect(LEGEND_KEYS).toContain(key);
    }
    expect(Object.keys(strings.weave.legend.items).sort()).toEqual([...LEGEND_KEYS].sort());
  });

  it('keeps the order of the design board and lists each mark once', () => {
    const keys = legendKeysOf(layout, lives);
    expect(keys).toEqual(LEGEND_KEYS.filter((key) => keys.includes(key)));
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(
      expect.arrayContaining(['known-day', 'between', 'after', 'before', 'uncertain-span', 'life']),
    );
  });
});

describe('a dense weave', () => {
  const crowded = comparison({
    lives: [{ n: A, born: between(-50, -49), died: between(2000, 2001) }],
    events: Array.from({ length: 40 }, (_, index) =>
      event({ n: 100 + index, title: `Crowd ${String(index)}`, start: exact(500 + index * 3) }),
    ),
    parts: Array.from({ length: 40 }, (_, index) => [A, 100 + index] as const),
  });
  const dense = layoutWeave(crowded, new Set(), { zoom: 50 });
  const out = canvasOf(dense, [quiet]);

  it('says how many events could fall in a gathered period, and never that they happened there', () => {
    expect(dense.groups.length).toBeGreaterThan(0);
    expect(out).toContain(`${String(dense.groups[0]?.count)} events could fall in this period`);
    expect(out).toMatch(
      /aria-label="\d+ events could fall in this period, from [^"]+ to [^"]+\. Zoom in to see them\."/,
    );
    expect(count('group', out)).toBe(dense.groups.length);
    // The events of a group are not drawn, and have no label.
    expect([...out.matchAll(/aria-posinset=/g)]).toHaveLength(dense.marks.length);
  });

  it('states what it leaves out, and points to the list view that has everything', () => {
    expect(out).toContain(
      `${String(dense.groupedEvents)} events are gathered into periods at this zoom.`,
    );
    expect(out).toContain('An event that could fall in two periods is counted in both.');
    expect(out).toContain(`${String(dense.hiddenLabels)} labels are left out for want of room.`);
    expect(out).toMatch(
      /Zoom in to see more\. <\/span>.*?<a [^>]*href="\/r\/3\/weave\?view=list"[^>]*>Open the list view/,
    );
  });

  it('says nothing is left out when everything has room', () => {
    const calm = canvasOf(layout, lives);
    expect(calm).not.toContain('Zoom in to see more.');
  });

  it('draws only the marks near the view, numbered among all of them, and the ones kept', () => {
    const spread = layoutWeave(crowded, new Set(), { zoom: 100 });
    const bottom = spread.height;
    const near = canvasOf(spread, [quiet], {
      view: { top: bottom - 200, bottom },
      keep: new Set([id(100)]),
    });
    const drawn = [...near.matchAll(/aria-posinset="(\d+)"/g)].map((match) => Number(match[1]));
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(40);
    expect(near).toContain('aria-setsize="40"');
    expect(drawn).toContain(1); // the first event is kept, though far above
    expect(near).toContain('Crowd 0.');
  });
});

describe('the bands of passages', () => {
  const trench = event({ n: 60, title: 'The Battle of the Trench', start: between(1440, 1470) });
  const medinan = event({
    n: 61,
    title: 'The Medinan period',
    kind: 'duration',
    displayClass: 'period',
    start: between(354, 360),
    end: between(3000, 3010),
  });
  const passages = weavePassages({
    passages: [
      passage(300, '33:9-10', { eventNs: [60] }),
      passage(301, '62:9', { eraN: 61 }),
      passage(302, 'Bukhari 3041', { kind: 'hadith', eventNs: [60] }),
    ],
    events: [trench, medinan],
    tagged: [60],
  });
  const stage = comparison({
    lives: [{ n: A, born: between(-50, -49), died: between(3000, 3001) }],
    events: [trench],
    parts: [[A, 60]],
    periods: [medinan],
  });
  const shown = (bands: ('revelation' | 'hadith')[]) =>
    layoutWeave(stage, new Set(), { zoom: 30, bands: { shown: bands, passages } });
  const wholeBand = canvasOf(shown(['revelation']), [quiet], {
    passageEvents: new Set([id(60)]),
  });
  const withBand = wholeBand.slice(0, wholeBand.indexOf(strings.weave.legend.heading));

  it('shows no band, and no column for one, until it is turned on', () => {
    const off = canvasOf(layoutWeave(stage, new Set(), { zoom: 30 }), [quiet]);
    expect(off).not.toContain('33:9-10');
    expect(count('bandColumn', off)).toBe(0);
    expect(count('head', off)).toBe(1);
  });

  it('lets a reader see Surat al-Ahzab 33:9–10 at the Battle of the Trench, and open it from there', () => {
    expect(count('bandColumn', withBand)).toBe(1);
    expect(count('head', withBand)).toBe(2); // the life, and the Revelation column
    expect(withBand).toContain('Revelation');
    const mark = new RegExp(
      `<li class="[^"]*\\b_bandMark_[0-9a-f]+[^"]*"[^>]*><a [^>]*href="/r/3/passages/${id(300)}"[^>]*>(.*?)</a>`,
    ).exec(withBand);
    expect(mark).not.toBeNull();
    expect(mark?.[1]).toContain('33:9-10');
    expect(mark?.[1]).toContain('Revealed during The Battle of the Trench.');
    // Its label says which verse it is, beside the mark.
    expect(withBand).toMatch(/_bandLabel_[0-9a-f]+[^>]*><span[^>]*>33:9-10<\/span>/);
    // The hadith are not in the Revelation band.
    expect(withBand).not.toContain('Bukhari 3041');
  });

  it('draws the Hadith band by itself, with its own column', () => {
    const hadith = canvasOf(shown(['hadith']), [quiet]);
    expect(hadith).toContain('Bukhari 3041');
    expect(hadith).toContain('Said during The Battle of the Trench.');
    expect(hadith).not.toContain('33:9-10');
    expect(hadith).toContain(`href="/r/3/passages/${id(302)}"`);
  });

  it('draws an era’s passages as one faint span that opens a list of them', () => {
    expect(count('bandSpan', withBand)).toBe(1);
    expect(withBand).toMatch(/<details[^>]*><summary[^>]*>1 passage in the Medinan phase/);
    expect(withBand).toContain(`href="/r/3/passages/${id(301)}"`);
  });

  it('puts a marker on the mark of an event with passages tied to it, and says so in words', () => {
    expect(count('passageMark', withBand)).toBe(1);
    expect(withBand).toContain('Passages are tied to this event.');
    const plain = canvasOf(shown(['revelation']), [quiet]);
    expect(count('passageMark', plain.slice(0, plain.indexOf(strings.weave.legend.heading)))).toBe(
      0,
    );
    expect(plain).not.toContain('Passages are tied to this event.');
  });

  it('adds the passage entries to the legend only for what is drawn', () => {
    const keys = legendKeysOf(shown(['revelation']), [quiet], true);
    expect(keys).toEqual(expect.arrayContaining(['passage', 'band-mark', 'band-era']));
    const off = legendKeysOf(layoutWeave(stage, new Set(), { zoom: 30 }), [quiet]);
    expect(off).not.toEqual(expect.arrayContaining(['passage']));
    expect(off).not.toEqual(expect.arrayContaining(['band-mark']));
  });
});

describe('the weave canvas with wide windows and lives of unknown dates', () => {
  const unknown = { born: between(null, null), died: between(null, null) };
  const dated = { born: between(-50, -49), died: between(2900, 2901) };
  const readable = comparison({
    lives: [
      { n: A, ...unknown },
      { n: B, ...unknown },
      { n: C, ...dated },
    ],
    events: [
      event({ n: 10, title: 'Narrow', start: between(300, 310) }),
      event({ n: 11, title: 'Decade-wide', start: between(500, 2500) }),
    ],
    parts: [
      [A, 10],
      [A, 11],
    ],
  });
  const readableLayout = layoutWeave(readable, new Set(), { zoom: 60 });
  const out = canvasOf(readableLayout, [
    { ...quiet, id: id(A), name: 'Has events' },
    { ...quiet, id: id(B), name: 'Has none' },
    { ...quiet, id: id(C), name: 'Dated', lifespan: { ah: '1 AH', ce: '622 CE' } },
  ]);
  const shown = out.slice(0, out.indexOf(strings.weave.legend.heading));

  it('says that birth and death are not known for a life drawn from its events only', () => {
    expect(shown).toContain(strings.weave.birthDeathUnknown);
    // A life with no event to draw it from still says that no dates are known.
    expect(shown).toContain(strings.weave.noDates);
    expect(shown.split(strings.weave.birthDeathUnknown)).toHaveLength(2);
  });

  it('draws a wide window as a bracket and has no solid or hatched parts in it', () => {
    expect(count('bracket', shown)).toBe(1);
    const bracket = /<li class="[^"]*_bracket_[^"]*"[^>]*>(.*?)<\/li>/.exec(shown)?.[1] ?? '';
    expect(bracket).not.toMatch(/_hatch_|_core_/);
    expect(bracket).toContain('Decade-wide');
  });

  it('puts the bracket in the legend, and the legend in a disclosure, not under the page', () => {
    expect(legendKeysOf(readableLayout, [])).toContain('wide');
    expect(out).toMatch(/<details[^>]*><summary>Marks in this weave<\/summary>/);
  });

  it('says what the zoom leaves out in a note of its own', () => {
    const crowded = comparison({
      lives: [{ n: A, ...dated }],
      events: Array.from({ length: 30 }, (_, at) => event({ n: 10 + at, start: exact(at * 3) })),
      parts: Array.from({ length: 30 }, (_, at) => [A, 10 + at] as const),
    });
    const dense = layoutWeave(crowded, new Set(), { zoom: 70 });
    expect(dense.hiddenLabels + dense.groupedEvents).toBeGreaterThan(0);
    expect(renderToStaticMarkup(<ZoomNote layout={dense} listHref="/list" />)).toContain(
      strings.weave.omitted.zoom,
    );
    // A phone gets the same note in one line (counts only), with the same link.
    const note = renderToStaticMarkup(<ZoomNote layout={dense} listHref="/list" />);
    expect(note).toMatch(/(labels? hidden|events? grouped) · /);
    expect(note.match(/href="\/list"/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<ZoomNote layout={readableLayout} listHref="/list" />)).toBe('');
  });
});
