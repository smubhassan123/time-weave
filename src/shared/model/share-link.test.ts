import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { hrefs } from './hrefs';
import type { ComparisonState } from './hrefs';
import { datesSettingOf, MAX_SELECTED_ENTITIES, weaveQuerySchema, ZOOM_MAX } from './public-api';
import { displaySettingValues } from './reader-cookie';
import {
  displayOverridesOf,
  latestAddress,
  latestPathSchema,
  noticeParams,
  noticeQuerySchema,
  shareLink,
  withoutParams,
} from './share-link';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const settings = { dates: 'ce', ages: 'solar' } as const;

/** What a page reads back from the query of an address, as `weaveQuerySchema` parses it. */
function readState(address: string): ComparisonState {
  const url = new URL(address, 'https://time-weave.test');
  const parsed = weaveQuerySchema.parse(Object.fromEntries(url.searchParams));
  return {
    entities: parsed.entities,
    mode: parsed.mode,
    ...(parsed.from === undefined ? {} : { from: parsed.from }),
    ...(parsed.to === undefined ? {} : { to: parsed.to }),
    ...(parsed.zoom === undefined ? {} : { zoom: parsed.zoom }),
    ...(parsed.cursor?.kind === 'event' ? { eventId: parsed.cursor.eventId } : {}),
    ...(parsed.cursor?.kind === 'instant' ? { date: parsed.cursor.at } : {}),
    ...(parsed.cursor?.kind === 'span'
      ? { date: `${parsed.cursor.from}..${parsed.cursor.to}` }
      : {}),
    ...(parsed.shared === '1' ? { sharedOnly: true } : {}),
    ...(parsed.bands === undefined ? {} : { bands: parsed.bands }),
    ...(parsed.dates === undefined ? {} : { dates: parsed.dates }),
    ...(parsed.ages === undefined ? {} : { ages: parsed.ages }),
  };
}

const idArbitrary = fc.uuid({ version: 4 });
const stateArbitrary: fc.Arbitrary<ComparisonState> = fc
  .record(
    {
      entities: fc.uniqueArray(idArbitrary, { minLength: 1, maxLength: MAX_SELECTED_ENTITIES }),
      mode: fc.constantFrom('lanes', 'merged'),
      window: fc
        .tuple(
          fc.integer({ min: -1_000_000_000, max: 1_000_000_000 }),
          fc.integer({ min: 1, max: 1_000_000 }),
        )
        .map(([from, length]) => ({ from: String(from), to: String(from + length) })),
      zoom: fc.integer({ min: 0, max: ZOOM_MAX }),
      eventId: idArbitrary,
      // The reading line: an instant, or a span that starts before it ends.
      date: fc.oneof(
        fc.integer({ min: -2_000_000_000, max: 2_000_000_000 }).map(String),
        fc
          .tuple(
            fc.integer({ min: -2_000_000_000, max: 2_000_000_000 }),
            fc.integer({ min: 1, max: 40_000_000 }),
          )
          .map(([from, length]) => `${String(from)}..${String(from + length)}`),
      ),
      sharedOnly: fc.constant(true as const),
      // The bands that are on, in the order the link writes them; none is a link with no parameter.
      bands: fc.constantFrom(
        ['revelation'] as const,
        ['hadith'] as const,
        ['revelation', 'hadith'] as const,
      ),
      dates: fc.constantFrom(...displaySettingValues.dates),
      ages: fc.constantFrom(...displaySettingValues.ages),
    },
    { requiredKeys: ['entities', 'mode'] },
  )
  .map(({ window, ...rest }) => ({ ...rest, ...window }))
  // An event is the more precise cursor, so a link that has one has no date.
  .map(({ eventId, date, ...rest }) => ({
    ...rest,
    ...(eventId === undefined ? (date === undefined ? {} : { date }) : { eventId }),
  }));

describe('the state of a shared link', () => {
  it('reads back from the address it was written to, whatever the view (round trip)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), stateArbitrary, (release, state) => {
        expect(readState(hrefs.comparison(release, state))).toEqual(state);
      }),
    );
  });

  it('keeps the whole view in the link, whether it names its edition or not', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 5000 }),
        stateArbitrary,
        fc.boolean(),
        (release, state, pinned) => {
          const link = shareLink({
            address: hrefs.comparison(release, state),
            pinned,
            settings: { dates: 'ah', ages: 'lunar' },
          });
          const url = new URL(link, 'https://time-weave.test');
          const opened = pinned ? link : latestAddress(['weave'], url.search, release);
          expect(readState(opened)).toEqual({ ...state, dates: 'ah', ages: 'lunar' });
          expect(new URL(opened, 'https://time-weave.test').pathname).toBe(
            `/r/${String(release)}/weave`,
          );
        },
      ),
    );
  });

  it('ignores a parameter it does not know, and every notice, when reading a weave', () => {
    const plain = `entities=${A},${B}&mode=merged&zoom=30`;
    expect(
      readState(`/r/7/weave?${plain}&utm_source=mail&notice=edition&moved=event:${A}&x`),
    ).toEqual(readState(`/r/7/weave?${plain}`));
  });

  it('leaves out a display choice that is not allowed, and reads the rest', () => {
    expect(readState(`/r/7/weave?entities=${A}&dates=julian&ages=solar`)).toEqual({
      entities: [A],
      mode: 'lanes',
      ages: 'solar',
    });
    expect(displayOverridesOf('?dates=ce&ages=nope&dates=ah')).toEqual({ dates: 'ah' });
  });
});

describe('shareLink', () => {
  const address = `/r/7/weave?entities=${A},${B}&mode=lanes&zoom=40`;

  it('goes through /latest unless the edition is kept', () => {
    expect(shareLink({ address, pinned: false, settings })).toBe(
      `/latest/weave?entities=${A},${B}&mode=lanes&zoom=40&dates=ce&ages=solar`,
    );
    expect(shareLink({ address, pinned: true, settings })).toBe(
      `/r/7/weave?entities=${A},${B}&mode=lanes&zoom=40&dates=ce&ages=solar`,
    );
  });

  it('works for every page of an edition, and leaves other pages where they are', () => {
    expect(
      shareLink({ address: `/r/7/lives/${A}/read/${B}?as=${A}`, pinned: false, settings }),
    ).toBe(`/latest/lives/${A}/read/${B}?as=${A}&dates=ce&ages=solar`);
    expect(shareLink({ address: '/lives', pinned: false, settings })).toBe(
      '/lives?dates=ce&ages=solar',
    );
    expect(shareLink({ address: '/r/7', pinned: false, settings })).toBe(
      '/latest?dates=ce&ages=solar',
    );
  });

  it('leaves the notices out, replaces the display choices, and keeps everything else', () => {
    expect(
      shareLink({
        address: `/r/7/events/${A}?notice=edition&as=${B}&dates=ah&moved=entity:${B}&ages=lunar&line=3#top`,
        pinned: true,
        settings,
      }),
    ).toBe(`/r/7/events/${A}?as=${B}&line=3&dates=ce&ages=solar`);
  });

  it('leaves out the words of the search that opened the page', () => {
    expect(
      shareLink({
        address: `/r/7/events/${A}?hl=al-%E1%B9%A2iddiq&as=${B}`,
        pinned: true,
        settings,
      }),
    ).toBe(`/r/7/events/${A}?as=${B}&dates=ce&ages=solar`);
  });

  it('is complete for an address with no query', () => {
    expect(shareLink({ address: `/r/3/lives/${A}`, pinned: false, settings })).toBe(
      `/latest/lives/${A}?dates=ce&ages=solar`,
    );
  });
});

describe('withoutParams', () => {
  it('takes the named parameters out and leaves the rest as written', () => {
    expect(withoutParams(`/r/7/weave?entities=${A},${B}&notice=edition&zoom=3`, ['notice'])).toBe(
      `/r/7/weave?entities=${A},${B}&zoom=3`,
    );
    expect(withoutParams('/r/7/weave?notice=edition', ['notice'])).toBe('/r/7/weave');
    expect(withoutParams('/lives', ['notice'])).toBe('/lives');
  });
});

describe('the old-link notices', () => {
  it('are written and read back', () => {
    const moved = { type: 'event', id: A } as const;
    expect(noticeParams({ edition: true, moved })).toEqual({
      notice: 'edition',
      moved: `event:${A}`,
    });
    expect(
      noticeQuerySchema.parse({ notice: 'edition', moved: `entity:${B}`, other: 'x' }),
    ).toEqual({ notice: 'edition', moved: { type: 'entity', id: B } });
    expect(noticeParams({ moved: { type: 'reading_path', id: A } })).toEqual({
      moved: `reading_path:${A}`,
    });
    expect(noticeQuerySchema.parse({ moved: `reading_path:${A}` })).toEqual({
      moved: { type: 'reading_path', id: A },
    });
    expect(noticeParams({})).toEqual({});
  });

  it.each([
    { notice: 'other' },
    { notice: ['edition', 'edition'] },
    { moved: 'entity' },
    { moved: `place:${A}` },
    { moved: 'entity:not-an-id' },
    { moved: [`event:${A}`] },
  ])('are ignored when they make no sense: %j', (query) => {
    expect(noticeQuerySchema.parse(query)).toEqual({});
  });
});

describe('/latest', () => {
  it('names a release path with the same query', () => {
    expect(latestAddress(['lives', A], '?dates=ce', 12)).toBe(`/r/12/lives/${A}?dates=ce`);
    expect(latestAddress(['weave'], '', 3)).toBe('/r/3/weave');
    expect(latestAddress(['v2', 'lives', A, 'read', B], '?order=time&as=everyone', 12)).toBe(
      `/r/12/v2/lives/${A}/read/${B}?order=time&as=everyone`,
    );
  });

  it.each([[[]], [['..']], [['.']], [['%2e%2e']], [['a', '']], [['a/b']], [['x?y']]])(
    'refuses a path that is not made of ids and names: %j',
    (path) => {
      expect(latestPathSchema.safeParse(path).success).toBe(false);
    },
  );

  it('takes ids, slugs, and page names', () => {
    expect(latestPathSchema.safeParse(['lives', A, 'read', 'abu-bakr_2']).success).toBe(true);
    expect(latestPathSchema.safeParse(['v2', 'lives', A, 'read', A]).success).toBe(true);
  });
});

describe('the dates a featured weave asks for', () => {
  it.each([
    [['hijri', 'ce'], undefined],
    [['ce', 'hijri'], 'ce-ah'],
    [['hijri'], 'ah'],
    [['ce'], 'ce'],
    [['ce', 'ce'], 'ce'],
    [[], undefined],
  ] as const)('%j asks for %s', (calendars, dates) => {
    expect(datesSettingOf(calendars)).toBe(dates);
  });
});
