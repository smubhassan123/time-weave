import { notFound } from 'next/navigation';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/server/http';
import {
  createScenarioFrom,
  type Scenario,
  type WorldInput,
} from '@/server/public/testing/memory-public';
import { getWeave } from '@/server/public/weave';
import type { WeaveRequest } from '@/server/public/weave';
import {
  endpointDateAt,
  occurrenceDateAt,
  pendingDate,
  span,
} from '@/server/release/testing/rules';
import { beforeRule, entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import type { ParticipationVersion, TimingRule } from '@/shared/model';

import { openAsWritten } from '../testing/open-link';

import WeavePage from './page';

const weave = vi.hoisted(() => ({ get: vi.fn(), open: vi.fn() }));
vi.mock('../open-link', () => ({ openLink: weave.open }));
vi.mock('@/server/public/pinned-weave', () => ({ getPinnedWeave: weave.get }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/r/1/weave',
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

// Lives, in lane order: a person with an uncertain birth, a person with an uncertain death, a tribe
// that still exists, and a dynasty the release has no dates for (so its events have no floor).
const [ALI, ABU_BAKR, TRIBE, DYNASTY] = [1, 2, 3, 7].map(id) as [string, string, string, string];
const [ALI_LIFE, ABU_BAKR_LIFE, TRIBE_LIFE, DYNASTY_LIFE] = [4, 5, 6, 8].map(id) as [
  string,
  string,
  string,
  string,
];
const [SHARED, SHARED_WINDOW, MONTH, AFTER, BEFORE, TENURE, UNCERTAIN, AROUND, PENDING, PERIOD] = [
  10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
].map(id) as [string, string, string, string, string, string, string, string, string, string];
const [UNDATED_ONE, UNDATED_TWO] = [20, 21].map(id) as [string, string];

/** The axis second a day of early 1970 starts at: the abstract worked fixtures count that way. */
const day = (n: number) => String(n * 86_400);
const days = (first: number, last: number) => span(day(first), day(last));

const monthDate = (eventId: string): TimingRule => {
  const rule = occurrenceDateAt(eventId, days(200, 230));
  return {
    ...rule,
    originalText: 'March 625 CE',
    sourceCalendar: 'gregorian',
    sourcePrecision: 'month',
    definition: {
      ...rule.definition,
      original: { form: 'date', calendar: 'gregorian', precision: 'month', year: 625, month: 3 },
    },
  } as TimingRule;
};

/** "Between these days": a window, with no precision of its own. */
const betweenDate = (eventId: string): TimingRule => {
  const rule = occurrenceDateAt(eventId, days(150, 170));
  return {
    ...rule,
    originalText: 'between 1 and 20 March',
    sourceCalendar: 'gregorian',
    sourcePrecision: 'window',
    definition: {
      ...rule.definition,
      original: {
        form: 'window',
        calendar: 'gregorian',
        from: { year: 625, month: 3, day: 1 },
        to: { year: 625, month: 3, day: 20 },
      },
    },
  } as TimingRule;
};

/** "Around day 260, give or take": a window that exists only because the author gave a tolerance. */
const aroundDate = (eventId: string): TimingRule => {
  const rule = occurrenceDateAt(eventId, days(250, 270));
  return {
    ...rule,
    originalText: 'around 625 CE',
    definition: { ...rule.definition, approximate: true },
  } as TimingRule;
};

const take = (entityId: string, eventId: string): ParticipationVersion => ({
  entityId,
  eventId,
  roleKey: 'participant',
  roleLabel: null,
  headline: null,
  narrative: null,
  editorialOrder: 0,
  impliedRulesEnabled: true,
});

const rules: [number, TimingRule][] = [
  [100, endpointDateAt({ eventId: ALI_LIFE, endpoint: 'start' }, days(0, 60))],
  [101, endpointDateAt({ eventId: ALI_LIFE, endpoint: 'end' }, days(400, 401))],
  [102, endpointDateAt({ eventId: ABU_BAKR_LIFE, endpoint: 'start' }, days(10, 11))],
  [103, endpointDateAt({ eventId: ABU_BAKR_LIFE, endpoint: 'end' }, days(380, 450))],
  [104, endpointDateAt({ eventId: TRIBE_LIFE, endpoint: 'start' }, days(5, 6))],
  [105, occurrenceDateAt(SHARED, days(100, 101))],
  [106, betweenDate(SHARED_WINDOW)],
  [107, monthDate(MONTH)],
  [108, beforeRule(SHARED, AFTER)],
  [109, beforeRule(BEFORE, SHARED)],
  [110, endpointDateAt({ eventId: TENURE, endpoint: 'start' }, days(120, 121))],
  [111, endpointDateAt({ eventId: TENURE, endpoint: 'end' }, days(180, 181))],
  [112, endpointDateAt({ eventId: UNCERTAIN, endpoint: 'start' }, days(250, 270))],
  [113, endpointDateAt({ eventId: UNCERTAIN, endpoint: 'end' }, days(300, 320))],
  [114, aroundDate(AROUND)],
  [115, beforeRule(SHARED, PENDING)],
  [116, pendingDate({ eventId: PENDING, endpoint: 'start' })],
  [117, endpointDateAt({ eventId: PERIOD, endpoint: 'start' }, days(90, 91))],
  [118, endpointDateAt({ eventId: PERIOD, endpoint: 'end' }, days(330, 331))],
];

const person = (entityId: string, lifespan: string, name: string) => ({
  id: entityId,
  lifespanEventId: lifespan,
  version: entityVersion(entityId, name),
});

/** Every mark of the `Main` board, in lives that are published and read back through the engine. */
const world: WorldInput = {
  entities: [
    person(ALI, ALI_LIFE, 'Ali'),
    person(ABU_BAKR, ABU_BAKR_LIFE, 'Abu Bakr'),
    {
      ...person(TRIBE, TRIBE_LIFE, 'The Tribe'),
      version: { ...entityVersion(TRIBE, 'The Tribe'), isOngoing: true },
    },
    person(DYNASTY, DYNASTY_LIFE, 'The Dynasty'),
  ],
  events: [
    { id: ALI_LIFE, version: eventVersion(ALI_LIFE, 'Life of Ali', 'lifespan') },
    { id: ABU_BAKR_LIFE, version: eventVersion(ABU_BAKR_LIFE, 'Life of Abu Bakr', 'lifespan') },
    { id: TRIBE_LIFE, version: eventVersion(TRIBE_LIFE, 'Life of The Tribe', 'lifespan') },
    { id: DYNASTY_LIFE, version: eventVersion(DYNASTY_LIFE, 'Life of The Dynasty', 'lifespan') },
    { id: SHARED, version: eventVersion(SHARED, 'The meeting') },
    { id: SHARED_WINDOW, version: eventVersion(SHARED_WINDOW, 'The council') },
    { id: MONTH, version: eventVersion(MONTH, 'The march') },
    { id: AFTER, version: eventVersion(AFTER, 'The return') },
    { id: BEFORE, version: eventVersion(BEFORE, 'The warning') },
    { id: TENURE, version: eventVersion(TENURE, 'The office', 'tenure') },
    { id: UNCERTAIN, version: eventVersion(UNCERTAIN, 'The residence', 'phase') },
    { id: AROUND, version: eventVersion(AROUND, 'The treaty') },
    { id: PENDING, version: eventVersion(PENDING, 'The oath') },
    { id: PERIOD, version: eventVersion(PERIOD, 'The first age', 'period') },
    { id: UNDATED_ONE, version: eventVersion(UNDATED_ONE, 'A rumour') },
    { id: UNDATED_TWO, version: eventVersion(UNDATED_TWO, 'A saying') },
  ],
  participations: [
    take(ALI, SHARED),
    take(ABU_BAKR, SHARED),
    take(ALI, SHARED_WINDOW),
    take(TRIBE, SHARED_WINDOW),
    take(ALI, MONTH),
    take(ABU_BAKR, AFTER),
    take(DYNASTY, BEFORE),
    take(ALI, TENURE),
    take(ABU_BAKR, UNCERTAIN),
    take(ALI, AROUND),
    take(TRIBE, PENDING),
    take(DYNASTY, UNDATED_ONE),
    take(DYNASTY, UNDATED_TWO),
  ],
  rules: rules.map(([n, rule]) => ({ id: id(n), rule })),
};

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenarioFrom(world);
});

const LIVES = [ALI, ABU_BAKR, TRIBE, DYNASTY];
const query = { entities: LIVES.join(',') };
const params = (release = '1') => Promise.resolve({ release });

const render = async (searchParams: Record<string, string | string[] | undefined> = query) =>
  renderToStaticMarkup(
    await WeavePage({ params: params(), searchParams: Promise.resolve(searchParams) }),
  );

beforeEach(() => {
  weave.open.mockReset();
  weave.open.mockImplementation(openAsWritten);
  weave.get.mockReset();
  weave.get.mockImplementation((release: number, request: WeaveRequest) =>
    getWeave(scenario.deps, { ...scenario.release, number: release }, request),
  );
});

describe('the weave page', () => {
  it('has one heading and one toolbar, with Share, the View menu and Display settings, as a weave and as a list', async () => {
    for (const view of [undefined, 'list']) {
      const html = await render({ ...query, ...(view === undefined ? {} : { view }) });
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html.match(/aria-label="Weave controls"/g)).toHaveLength(1);
      expect(html).toContain('>Share</button>');
      expect(html).toContain('aria-label="View options"');
      expect(html).toContain('>Display settings</button>');
      // The toolbar replaces the page's own row of buttons and the site header.
      expect(html).not.toContain('<header');
    }
  });

  it('draws every mark of the Main board from what the engine answers', async () => {
    const html = await render();
    // The legend is in the View menu, before the canvas.
    const canvas = html.slice(html.indexOf('Weave of lives. Scroll to move through time.'));
    const count = (name: string) =>
      [...canvas.matchAll(new RegExp(`class="[^"]*\\b_${name}_[0-9a-f]+`, 'g'))].length;
    // Beads and spans, one `li` each, by the shape the timing earns.
    const marks = Object.fromEntries(
      ['knownDay', 'knownPeriod', 'between', 'after', 'before', 'span', 'uncertainSpan'].map(
        (name) => [name, count(name)],
      ),
    );
    expect(marks).toEqual({
      knownDay: 2, // the meeting, once for each of its two lives
      knownPeriod: 1,
      between: 4, // the council (two lives), the treaty, the return
      after: 1,
      before: 1,
      span: 1,
      uncertainSpan: 1,
    });
    expect(count('stitch')).toBe(2); // one stitch for each shared event, not one for each life
    expect(count('stitchBand')).toBe(1); // the council is uncertain, so its stitch is a band
    expect(count('wash')).toBe(1);
    expect(count('pendingBadge')).toBe(1);
    expect(count('core')).toBe(1);
    expect(count('edge')).toBe(1); // the tribe goes on
    expect(canvas).toContain('around 625 CE');
    expect(html).toContain('2 undated');
    expect(html).toContain(`/r/1/lives/${DYNASTY}/undated`);
    expect(html).toContain('4 lives');
    for (const name of ['Ali', 'Abu Bakr', 'The Tribe', 'The Dynasty', 'The first age']) {
      expect(canvas).toContain(name);
    }
  });

  it('lists a legend entry for every mark that is on the canvas, in words', async () => {
    const html = await render();
    const legend = html.slice(
      html.indexOf('Marks in this weave'),
      html.indexOf('Weave of lives. Scroll to move through time.'),
    );
    for (const name of [
      'Known day.',
      'Known month or year.',
      'Sometime between.',
      'After.',
      'Before.',
      'A span.',
      'Span with uncertain ends.',
      'A life.',
      'Continues.',
      'A shared moment.',
      'A period.',
      'Loose beads.',
      'Approximate.',
      'Date being worked out.',
    ]) {
      expect(legend).toContain(name);
    }
  });

  it('shows the same lives and events as a table in time order with view=list', async () => {
    const html = await render({ ...query, view: 'list', shared: undefined });
    expect(html).toContain('<table');
    expect(html).not.toContain('Marks in this weave');
    expect(html).toContain(
      'The same weave, in time order. 11 events · 2 undated listed at the end.',
    );
    // Every event the canvas draws is a row, and the events with no date come last.
    const at = (title: string) => html.indexOf(`>${title}</a>`);
    const dated = [
      'The meeting',
      'The council',
      'The march',
      'The return',
      'The warning',
      'The office',
      'The residence',
      'The treaty',
      'The oath',
    ];
    expect(dated.every((title) => at(title) > 0)).toBe(true);
    expect(Math.max(...dated.map(at))).toBeLessThan(Math.min(at('A rumour'), at('A saying')));
    expect(html).toContain('The first age');
    // The warning is "before the meeting" and the return "after" it, as the weave draws them.
    expect(at('The warning')).toBeLessThan(at('The meeting'));
    expect(at('The meeting')).toBeLessThan(at('The return'));
  });

  it('keeps the shared filter and the event the reader was at in the list', async () => {
    const html = await render({ ...query, view: 'list', shared: '1', cursor: `event:${SHARED}` });
    expect(html).toContain('>The meeting</a>');
    expect(html).not.toContain('>The march</a>');
    expect(html).not.toContain('>A rumour</a>');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain(`view=list`);
  });

  it('opens the event the query names, read as the life it names', async () => {
    const closed = await render();
    expect(closed).not.toContain('Event opened from the weave');

    const open = await render({ ...query, open: SHARED, as: ALI, cursor: `event:${SHARED}` });
    expect(open).toContain('aria-label="Event opened from the weave"');
    expect(open).toContain('The meeting');
  });

  it('links to the same weave in weave v2, with the lives, the open event and who it is read as, as a weave and as a list', async () => {
    const lives = LIVES.join(',');
    const href = async (extra: Record<string, string>) =>
      /<a [^>]*href="(\/weaves\/v2[^"]*)"[^>]*>Open the new weave<\/a>/
        .exec(await render({ ...query, ...extra }))?.[1]
        ?.replaceAll('&amp;', '&');
    expect(await href({})).toBe(`/weaves/v2?entities=${lives}`);
    expect(await href({ open: SHARED, as: ALI, cursor: `event:${SHARED}` })).toBe(
      `/weaves/v2?entities=${lives}&open=${SHARED}&as=${ALI}&cursor=event:${SHARED}`,
    );
    expect(await href({ view: 'list', shared: '1' })).toBe(
      `/weaves/v2?entities=${lives}&view=list&shared=1`,
    );
    // It is in the bar on the web and again in the View menu for a phone.
    expect((await render()).match(/>Open the new weave</g)).toHaveLength(2);
  });

  it('opens with the reading line panel, and takes a date or a year as where the line is', async () => {
    expect(await render()).toContain('aria-label="At the reading line"');
    expect(await render({ ...query, cursor: 'date:86400' })).toContain('At the reading line');
    expect(await render({ ...query, cursor: 'date:0..86400' })).toContain('At the reading line');
    await expect(render({ ...query, cursor: 'date:86400..0' })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('ignores an open event that is not in the weave, and refuses one that is not an id', async () => {
    const html = await render({ ...query, open: id(99), as: ALI });
    expect(html).not.toContain('Event opened from the weave');
    await expect(render({ ...query, open: 'badr' })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(render({ ...query, as: 'nobody' })).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('opens with the bands of passages the link names, and with both off when it names none', async () => {
    const on = (html: string, name: string) =>
      new RegExp(`aria-pressed="(true|false)"[^>]*><span[^>]*></span>${name}<`).exec(html)?.[1];
    const plain = await render();
    expect([on(plain, 'Revelation'), on(plain, 'Hadith')]).toEqual(['false', 'false']);
    const both = await render({ ...query, bands: 'hadith,revelation' });
    expect([on(both, 'Revelation'), on(both, 'Hadith')]).toEqual(['true', 'true']);
    const one = await render({ ...query, bands: 'hadith' });
    expect([on(one, 'Revelation'), on(one, 'Hadith')]).toEqual(['false', 'true']);
    // A band the link does not know is off, and a link that repeats the parameter still opens.
    const unknown = await render({ ...query, bands: 'poetry' });
    expect([on(unknown, 'Revelation'), on(unknown, 'Hadith')]).toEqual(['false', 'false']);
    const repeated = await render({ ...query, bands: ['hadith', 'revelation'] });
    expect([on(repeated, 'Revelation'), on(repeated, 'Hadith')]).toEqual(['false', 'false']);
    // The Revelation column is drawn when it is on, and not before.
    expect(plain).not.toContain('aria-label="Revelation"');
    expect(both).toContain('aria-label="Revelation"');
  });

  it('keeps the bands in the links to the list and back', async () => {
    const html = await render({ ...query, bands: 'revelation' });
    expect(html).toContain('view=list');
    expect(html).toMatch(/href="[^"]*bands=revelation[^"]*view=list/);
    const list = await render({ ...query, bands: 'revelation', view: 'list' });
    expect(list).toMatch(/href="[^"]*bands=revelation[^"]*"/);
  });

  it('asks for the release of the path and the lives of the query', async () => {
    await render({ ...query, mode: 'lanes' });
    expect(weave.get).toHaveBeenCalledWith(1, {
      entities: LIVES,
      from: undefined,
      to: undefined,
      mode: 'lanes',
    });
  });

  it('is a 404 for a query that is not a weave, a release that is not a number, or an unknown life', async () => {
    for (const bad of [{}, { entities: 'not-an-id' }, { ...query, from: '1.50' }]) {
      await expect(render(bad)).rejects.toThrow('NEXT_NOT_FOUND');
    }
    await expect(
      WeavePage({ params: params('0'), searchParams: Promise.resolve(query) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    weave.get.mockRejectedValue(new AppError('not_found', 'No such life'));
    await expect(render()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });

  it('opens a link that carries display choices, and ignores a choice that is not allowed', async () => {
    await render({ ...query, dates: 'ce', ages: 'bogus', utm_source: 'mail' });
    expect(weave.get).toHaveBeenCalledWith(1, expect.objectContaining({ entities: LIVES }));
  });

  describe('an old link', () => {
    it('asks for the lives of the query, and the event the weave opens at', async () => {
      await render({ entities: `${ALI},${ABU_BAKR}`, cursor: `event:${SHARED}`, zoom: '40' });
      const [input] = weave.open.mock.calls[0] as [
        {
          release: string;
          refs: unknown;
          address: (release: number, ids: string[]) => { pathname: string; query: unknown };
        },
      ];
      expect(input.release).toBe('1');
      expect(input.refs).toEqual([
        { type: 'entity', ref: ALI },
        { type: 'entity', ref: ABU_BAKR },
        { type: 'event', ref: SHARED, lenient: true },
      ]);
      // The lives and the event are put back where they were, and the rest of the query stays.
      expect(input.address(5, [ALI, ABU_BAKR, DYNASTY])).toEqual({
        pathname: '/r/5/weave',
        query: {
          entities: `${ALI},${ABU_BAKR}`,
          cursor: `event:${DYNASTY}`,
          zoom: '40',
        },
      });
    });

    it('follows the event that is open, as it follows the one the weave opens at', async () => {
      await render({ ...query, cursor: `event:${SHARED}`, open: MONTH, as: ALI });
      const [input] = weave.open.mock.calls[0] as [
        {
          refs: unknown;
          address: (release: number, ids: string[]) => { pathname: string; query: unknown };
        },
      ];
      expect(input.refs).toEqual([
        ...LIVES.map((life) => ({ type: 'entity', ref: life })),
        { type: 'event', ref: SHARED, lenient: true },
        { type: 'event', ref: MONTH, lenient: true },
      ]);
      // Both events that were merged away are put back as the events they became.
      expect(input.address(5, [...LIVES, AFTER, BEFORE])).toEqual({
        pathname: '/r/5/weave',
        query: { ...query, cursor: `event:${AFTER}`, open: BEFORE, as: ALI },
      });
      // An address that names only the open event maps it to the one place it can be.
      await render({ ...query, open: MONTH });
      const [only] = weave.open.mock.calls[1] as [typeof input];
      expect(only.address(5, [...LIVES, AFTER])).toEqual({
        pathname: '/r/5/weave',
        query: { ...query, open: AFTER },
      });
    });

    it('opens an event that was retired with nothing to replace it nowhere, and says nothing of it', async () => {
      const gone = id(97);
      const html = await render({ ...query, cursor: `event:${gone}`, open: gone, as: ALI });
      expect(html).not.toContain('Event opened from the weave');
      expect(html).not.toContain(gone);
      expect(html).toContain('aria-label="At the reading line"');
    });

    it('shows the notice it brought the reader with, and offers to share the view', async () => {
      weave.open.mockResolvedValue({
        kind: 'open',
        release: 1,
        ids: LIVES,
        notice: { edition: true, moved: null },
      });
      const html = await render();
      expect(html).toContain('This link was made for an earlier edition of the data');
      expect(html).toContain('Share this view');
    });

    it('is a notice, not a missing page, for a life the author retired', async () => {
      weave.open.mockResolvedValue({ kind: 'archived', type: 'entity', title: 'The Lost Tribe' });
      const html = await render();
      expect(html).toContain('“The Lost Tribe” is no longer in the collection');
      expect(weave.get).not.toHaveBeenCalled();
    });
  });

  it('lets any other failure through', async () => {
    weave.get.mockRejectedValue(new Error('the database is down'));
    await expect(render()).rejects.toThrow('the database is down');
  });
});
