import { describe, expect, it } from 'vitest';

import { hrefs } from './hrefs';
import { PREVIEW_RELEASE, releaseApiRoot, releaseRoot } from './preview';
import {
  EVERYONE,
  compareQuerySchema,
  comparisonQuerySchema,
  weaveQuerySchema,
  weavesQuerySchema,
  weavesV2QuerySchema,
} from './public-api';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

describe('hrefs for the preview', () => {
  it('opens the author’s preview where a release would be, for every page', () => {
    expect(hrefs.entity(PREVIEW_RELEASE, A)).toBe(`/author/preview/lives/${A}`);
    expect(hrefs.event(PREVIEW_RELEASE, A)).toBe(`/author/preview/events/${A}`);
    expect(hrefs.lifeReadingV1(PREVIEW_RELEASE, A, B)).toBe(`/author/preview/lives/${A}/read/${B}`);
    expect(hrefs.lifeReading(PREVIEW_RELEASE, A, B)).toBe(
      `/author/preview/v2/lives/${A}/read/${B}`,
    );
    expect(hrefs.passage(PREVIEW_RELEASE, A)).toBe(`/author/preview/passages/${A}`);
    expect(hrefs.search(PREVIEW_RELEASE, 'ali')).toBe('/author/preview/search?q=ali');
    expect(hrefs.comparison(PREVIEW_RELEASE, { entities: [A], mode: 'lanes', open: B })).toBe(
      `/author/preview/weave?entities=${A}&mode=lanes&open=${B}`,
    );
  });

  it('keeps every published release at its own number', () => {
    expect(releaseRoot(7)).toBe('/r/7');
    expect(releaseApiRoot(7)).toBe('/api/r/7');
    expect(releaseApiRoot(PREVIEW_RELEASE)).toBe('/author/preview/api');
  });
});

describe('hrefs', () => {
  it('pins every page to the release number', () => {
    expect(hrefs.entity(3, A)).toBe(`/r/3/lives/${A}`);
    expect(hrefs.event(3, A)).toBe(`/r/3/events/${A}`);
    expect(hrefs.asset(3, A)).toBe(`/r/3/assets/${A}`);
  });

  it('names a listed source by an id a citation can link to on the same page', () => {
    expect(hrefs.sourceAnchor(A)).toBe(`source-${A}`);
  });

  it('opens the undated events of a life under the life’s own page', () => {
    expect(hrefs.undated(3, A)).toBe(`${hrefs.entity(3, A)}/undated`);
  });

  it('opens a life at its start, or at an event, in the older reader', () => {
    expect(hrefs.lifeReadingV1(7, A)).toBe(`/r/7/lives/${A}/read`);
    expect(hrefs.lifeReadingV1(7, A, B)).toBe(`/r/7/lives/${A}/read/${B}`);
  });

  it('opens a reading in reader v2 by default, with the same arguments as the older reader', () => {
    expect(hrefs.lifeReading(7, A)).toBe(`/r/7/v2/lives/${A}/read`);
    expect(hrefs.lifeReading(7, A, B)).toBe(`/r/7/v2/lives/${A}/read/${B}`);
    expect(hrefs.lifeReading(7, A, B, 'time')).toBe(`/r/7/v2/lives/${A}/read/${B}?order=time`);
    expect(hrefs.lifeReading(7, A, undefined, 'telling')).toBe(
      `/r/7/v2/lives/${A}/read?order=telling`,
    );
    expect(hrefs.lifeReading(7, A, B, undefined, B)).toBe(`/r/7/v2/lives/${A}/read/${B}?as=${B}`);
    expect(hrefs.lifeReading(7, A, B, 'telling', 'everyone')).toBe(
      `/r/7/v2/lives/${A}/read/${B}?order=telling&as=everyone`,
    );
  });

  it('names the order only when asked: the telling if the life has one is the default, so time is spelled out', () => {
    expect(hrefs.lifeReadingV1(7, A, B, 'time')).toBe(`/r/7/lives/${A}/read/${B}?order=time`);
    expect(hrefs.lifeReadingV1(7, A, B, 'telling')).toBe(`/r/7/lives/${A}/read/${B}?order=telling`);
    expect(hrefs.lifeReadingV1(7, A, undefined, 'telling')).toBe(
      `/r/7/lives/${A}/read?order=telling`,
    );
  });

  it('opens an event read as someone, on the life’s page or on its own', () => {
    expect(hrefs.event(7, A, B)).toBe(`/r/7/events/${A}?as=${B}`);
    expect(hrefs.event(7, A, 'everyone')).toBe(`/r/7/events/${A}?as=everyone`);
    expect(hrefs.lifeReadingV1(7, A, B, undefined, B)).toBe(`/r/7/lives/${A}/read/${B}?as=${B}`);
    expect(hrefs.lifeReadingV1(7, A, B, 'telling', 'everyone')).toBe(
      `/r/7/lives/${A}/read/${B}?order=telling&as=everyone`,
    );
  });

  it('lists everyone in an event, with the life in view when there is one', () => {
    expect(hrefs.eventPeople(7, A)).toBe(`/r/7/events/${A}/people`);
    expect(hrefs.eventPeople(7, A, B)).toBe(`/r/7/events/${A}/people?life=${B}`);
  });

  it('opens a path at its start, or at a step', () => {
    expect(hrefs.path(7, A)).toBe(`/r/7/paths/${A}`);
    expect(hrefs.path(7, A, B)).toBe(`/r/7/paths/${A}/read/${B}`);
  });

  it('names the Qur’an, a surah, the hadith, a hadith collection, and a passage by id', () => {
    expect(hrefs.quran(7)).toBe('/r/7/quran');
    expect(hrefs.surah(7, 33)).toBe('/r/7/quran/33');
    expect(hrefs.hadith(7)).toBe('/r/7/hadith');
    expect(hrefs.hadithCollection(7, 'abu-dawud')).toBe('/r/7/hadith/abu-dawud');
    expect(hrefs.passage(7, A)).toBe(`/r/7/passages/${A}`);
  });

  it('names the weave and "Compare with…" without their query', () => {
    expect(hrefs.weavePath(7)).toBe('/r/7/weave');
    expect(hrefs.comparePath(7)).toBe('/r/7/compare');
  });

  it('carries the display choices of a weave link, and leaves them out when there are none', () => {
    const state = { entities: [A], mode: 'lanes', dates: 'ce', ages: 'solar' } as const;
    expect(hrefs.comparison(7, state)).toBe(
      `/r/7/weave?entities=${A}&mode=lanes&dates=ce&ages=solar`,
    );
    expect(hrefs.comparison(7, { ...state, dates: undefined, ages: undefined })).toBe(
      `/r/7/weave?entities=${A}&mode=lanes`,
    );
    expect(
      weaveQuerySchema.parse(
        Object.fromEntries(new URL(hrefs.comparison(7, state), 'https://x.test').searchParams),
      ),
    ).toMatchObject({ dates: 'ce', ages: 'solar' });
  });

  it('builds a weave link that the comparison query accepts', () => {
    const href = hrefs.comparison(7, { entities: [B, A], mode: 'merged' });
    expect(href).toBe(`/r/7/weave?entities=${B},${A}&mode=merged`);
    const query = Object.fromEntries(new URL(href, 'https://example.test').searchParams);
    expect(comparisonQuerySchema.parse(query)).toMatchObject({ entities: [B, A], mode: 'merged' });
  });
});

describe('hrefs: weave view state', () => {
  it('carries the view in the query the weave page reads, and nothing it was not given', () => {
    const href = hrefs.comparison(7, {
      entities: [A, B],
      mode: 'lanes',
      from: '-100',
      to: '200.5',
      zoom: 40,
      eventId: B,
      sharedOnly: true,
    });
    expect(href).toBe(
      `/r/7/weave?entities=${A},${B}&mode=lanes&from=-100&to=200.5&zoom=40&cursor=event:${B}&shared=1`,
    );
    const query = Object.fromEntries(new URL(href, 'https://example.test').searchParams);
    expect(weaveQuerySchema.parse(query)).toEqual({
      entities: [A, B],
      mode: 'lanes',
      from: '-100',
      to: '200.5',
      zoom: 40,
      cursor: { kind: 'event', eventId: B },
      shared: '1',
    });
    expect(hrefs.comparison(7, { entities: [A], mode: 'lanes', sharedOnly: false })).toBe(
      `/r/7/weave?entities=${A}&mode=lanes`,
    );
  });

  it('carries the bands that are on, and leaves them out when none is', () => {
    const parse = (link: string) =>
      weaveQuerySchema.parse(
        Object.fromEntries(new URL(link, 'https://example.test').searchParams),
      );
    const base = { entities: [A], mode: 'lanes' } as const;

    const both = hrefs.comparison(7, { ...base, bands: ['revelation', 'hadith'] });
    expect(both).toBe(`/r/7/weave?entities=${A}&mode=lanes&bands=revelation,hadith`);
    expect(parse(both).bands).toEqual(['revelation', 'hadith']);
    expect(parse(hrefs.comparison(7, { ...base, bands: ['hadith'] })).bands).toEqual(['hadith']);

    // Off is the default: no band, no parameter, and a link without one opens with both off.
    expect(hrefs.comparison(7, { ...base, bands: [] })).toBe(`/r/7/weave?entities=${A}&mode=lanes`);
    expect(parse(hrefs.comparison(7, base)).bands).toBeUndefined();
  });

  it('reads only the bands it knows, once each and in order; anything else is off', () => {
    const read = (bands: string) => weaveQuerySchema.parse({ entities: A, bands }).bands;
    expect(read('hadith,revelation,hadith')).toEqual(['revelation', 'hadith']);
    expect(read('revelation,poetry')).toEqual(['revelation']);
    expect(read('poetry')).toEqual([]);
    expect(read('')).toEqual([]);
    // A repeated parameter is not a value of it, so the bands are off and the weave still opens.
    expect(weaveQuerySchema.parse({ entities: A, bands: ['hadith', 'revelation'] }).bands).toBe(
      undefined,
    );
  });

  it('carries the open event and who it is read as, and only when it is open', () => {
    const base = { entities: [A, B], mode: 'lanes', zoom: 40, eventId: B } as const;
    const href = hrefs.comparison(7, { ...base, open: B, as: A });
    expect(href).toBe(
      `/r/7/weave?entities=${A},${B}&mode=lanes&zoom=40&cursor=event:${B}&open=${B}&as=${A}`,
    );
    const parse = (link: string) =>
      weaveQuerySchema.parse(
        Object.fromEntries(new URL(link, 'https://example.test').searchParams),
      );
    expect(parse(href)).toMatchObject({ open: B, as: A, cursor: { kind: 'event', eventId: B } });

    const everyone = hrefs.comparison(7, { ...base, open: B, as: EVERYONE });
    expect(everyone.endsWith(`&open=${B}&as=everyone`)).toBe(true);
    expect(parse(everyone)).toMatchObject({ open: B, as: EVERYONE });

    const closed = hrefs.comparison(7, base);
    expect(closed).not.toContain('open=');
    expect(closed).not.toContain('as=');
    expect(parse(closed).open).toBeUndefined();
    expect(parse(closed).as).toBeUndefined();
  });

  it('carries the moment at the reading line as a date cursor, unless an event is the cursor', () => {
    const parse = (link: string) =>
      weaveQuerySchema.parse(
        Object.fromEntries(new URL(link, 'https://example.test').searchParams),
      );
    const base = { entities: [A], mode: 'lanes', zoom: 40 } as const;

    const instant = hrefs.comparison(7, { ...base, date: '-86400' });
    expect(instant).toBe(`/r/7/weave?entities=${A}&mode=lanes&zoom=40&cursor=date:-86400`);
    expect(parse(instant).cursor).toEqual({ kind: 'instant', at: '-86400' });

    const span = hrefs.comparison(7, { ...base, date: '0..31536000' });
    expect(parse(span).cursor).toEqual({ kind: 'span', from: '0', to: '31536000' });

    expect(hrefs.comparison(7, { ...base, eventId: B, date: '0' })).toContain(`cursor=event:${B}`);
    expect(hrefs.comparison(7, { ...base, eventId: B, date: '0' })).not.toContain('date:');
  });

  it('refuses an open event or a perspective that is not an id', () => {
    const base = { entities: A };
    expect(weaveQuerySchema.safeParse({ ...base, open: 'badr' }).success).toBe(false);
    expect(weaveQuerySchema.safeParse({ ...base, open: B, as: 'nobody' }).success).toBe(false);
    expect(weaveQuerySchema.safeParse({ ...base, open: B, as: 'everyone' }).success).toBe(true);
  });

  it('refuses a zoom outside the levels and a reversed window', () => {
    const base = { entities: A, mode: 'lanes' };
    expect(weaveQuerySchema.safeParse({ ...base, zoom: '101' }).success).toBe(false);
    expect(weaveQuerySchema.safeParse({ ...base, zoom: '1.5' }).success).toBe(false);
    expect(weaveQuerySchema.safeParse({ ...base, from: '5', to: '5' }).success).toBe(false);
    expect(weaveQuerySchema.safeParse({ ...base, zoom: '100' }).success).toBe(true);
  });

  it('names the compare page by the lives in view, the event read, and the zoom', () => {
    expect(hrefs.compare(7, { entities: [A, B], eventId: B, zoom: 12 })).toBe(
      `/r/7/compare?entities=${A},${B}&event=${B}&zoom=12`,
    );
    expect(hrefs.compare(7, { entities: [A] })).toBe(`/r/7/compare?entities=${A}`);
  });

  it('reads what hrefs.compare writes, and refuses a zoom or an event that is not one', () => {
    const query = {
      entities: `${A},${B}`,
      event: B,
      zoom: '12',
    };
    expect(compareQuerySchema.parse(query)).toEqual({ entities: [A, B], event: B, zoom: 12 });
    expect(compareQuerySchema.safeParse({ entities: A }).success).toBe(true);
    expect(compareQuerySchema.safeParse({ ...query, zoom: '101' }).success).toBe(false);
    expect(compareQuerySchema.safeParse({ ...query, event: 'x' }).success).toBe(false);
  });
});

describe('hrefs: the picker of lives', () => {
  const search = (href: string) => Object.fromEntries(new URL(href, 'https://x').searchParams);

  it('keeps the lives picked on the Weaves page in `entities=`, and reads them back in order', () => {
    expect(hrefs.weaves([])).toBe('/weaves');
    const href = hrefs.weaves([B, A]);
    expect(href).toBe(`/weaves?entities=${B},${A}`);
    expect(weavesQuerySchema.parse(search(href))).toEqual({ entities: [B, A] });
    expect(weavesQuerySchema.parse(search(hrefs.weaves([])))).toEqual({});
  });

  it('keeps the lives picked on Compare in `with=`, beside the lives in view and the event read', () => {
    const state = { entities: [A], picked: [B], eventId: B, zoom: 12 };
    const href = hrefs.compare(7, state);
    expect(href).toBe(`/r/7/compare?entities=${A}&with=${B}&event=${B}&zoom=12`);
    expect(compareQuerySchema.parse(search(href))).toEqual({
      entities: [A],
      with: [B],
      event: B,
      zoom: 12,
    });
  });

  it('leaves `with=` out when no life is picked', () => {
    expect(hrefs.compare(7, { entities: [A], picked: [] })).toBe(`/r/7/compare?entities=${A}`);
  });

  it('refuses a picked life that is not an id, and more lives than a weave holds', () => {
    expect(compareQuerySchema.safeParse({ entities: A, with: 'x' }).success).toBe(false);
    const many = Array.from(
      { length: 21 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    );
    expect(weavesQuerySchema.safeParse({ entities: many.join(',') }).success).toBe(false);
  });
});

describe('hrefs: search', () => {
  it('names the search page of a release, with the text when there is one', () => {
    expect(hrefs.search(7)).toBe('/r/7/search');
    expect(hrefs.search(7, 'al-Ṣiddīq & ʿAlī')).toBe(
      '/r/7/search?q=al-%E1%B9%A2idd%C4%ABq%20%26%20%CA%BFAl%C4%AB',
    );
  });

  it('adds the words of a search to the page a result opens, whether it has a query or not', () => {
    expect(hrefs.highlighted(hrefs.event(7, A), 'Ali')).toBe(`/r/7/events/${A}?hl=Ali`);
    expect(hrefs.highlighted(hrefs.event(7, A, B), 'ʿAlī')).toBe(
      `/r/7/events/${A}?as=${B}&hl=%CA%BFAl%C4%AB`,
    );
  });

  it('asks for the list view of a weave only when it is wanted, in a query the weave page reads', () => {
    const href = hrefs.comparison(7, {
      entities: [A],
      mode: 'lanes',
      sharedOnly: true,
      view: 'list',
    });
    expect(href).toBe(`/r/7/weave?entities=${A}&mode=lanes&shared=1&view=list`);
    expect(
      weaveQuerySchema.parse(
        Object.fromEntries(new URL(href, 'https://example.test').searchParams),
      ),
    ).toMatchObject({ view: 'list', shared: '1' });
    expect(hrefs.comparison(7, { entities: [A], mode: 'lanes' })).not.toContain('view');
  });
});

describe('hrefs: weave v2 (M85)', () => {
  const search = (href: string) => Object.fromEntries(new URL(href, 'https://x').searchParams);

  it('names the landing with nothing, and the canvas by lives or a period', () => {
    expect(hrefs.weavesV2(null)).toBe('/weaves/v2');
    expect(hrefs.weavesV2(null, { entities: [] })).toBe('/weaves/v2');
    expect(hrefs.weavesV2(null, { entities: [B, A] })).toBe(`/weaves/v2?entities=${B},${A}`);
    expect(hrefs.weavesV2(null, { period: A })).toBe(`/weaves/v2?period=${A}`);
  });

  it('writes a range of years as since and until, each in full words with its space written out, either one alone', () => {
    expect(hrefs.weavesV2(null, { since: '1 AH', until: '622 CE' })).toBe(
      '/weaves/v2?since=1%20AH&until=622%20CE',
    );
    expect(hrefs.weavesV2(null, { entities: [A], until: '44 BCE' })).toBe(
      `/weaves/v2?entities=${A}&until=44%20BCE`,
    );
    expect(hrefs.weavesV2(7, { since: '11 AH' })).toBe('/weaves/v2?since=11%20AH&release=7');
    const href = hrefs.weavesV2(null, { since: '1 AH', until: '622 CE' });
    expect(weavesV2QuerySchema.parse(search(href))).toEqual({ since: '1 AH', until: '622 CE' });
  });

  it('leaves `release=` out without a release and ends with it otherwise', () => {
    expect(hrefs.weavesV2(7, { entities: [A] })).toBe(`/weaves/v2?entities=${A}&release=7`);
    expect(hrefs.weavesV2(7)).toBe('/weaves/v2?release=7');
    expect(hrefs.weavesV2(null, { entities: [A] })).not.toContain('release');
  });

  it('writes the view with the weave’s own names, and the query schema reads every one back', () => {
    const href = hrefs.weavesV2(7, {
      entities: [A, B],
      period: B,
      open: A,
      as: B,
      eventId: A,
      view: 'list',
      sharedOnly: true,
      bands: ['revelation', 'hadith'],
      dates: 'ce',
      ages: 'solar',
    });
    expect(href).toBe(
      `/weaves/v2?entities=${A},${B}&period=${B}&open=${A}&as=${B}&cursor=event:${A}&view=list&shared=1&bands=revelation,hadith&dates=ce&ages=solar&release=7`,
    );
    expect(weavesV2QuerySchema.parse(search(href))).toEqual({
      entities: [A, B],
      period: B,
      open: A,
      as: B,
      cursor: { kind: 'event', eventId: A },
      view: 'list',
      shared: '1',
      bands: ['revelation', 'hadith'],
      dates: 'ce',
      ages: 'solar',
      release: 7,
    });
  });
});

describe('the query of weave v2', () => {
  it('reads no parameter at all as the landing', () => {
    expect(weavesV2QuerySchema.parse({})).toEqual({});
  });

  it('accepts zoom, mode, from and to of the current weave and does not read them', () => {
    const query = { entities: A, zoom: '40', mode: 'merged', from: '10', to: '20' };
    expect(weavesV2QuerySchema.parse(query)).toEqual({ entities: [A] });
    // Even a value the current weave would refuse opens the page.
    expect(
      weavesV2QuerySchema.parse({ zoom: '1000', mode: 'sideways', from: 'x', to: '1' }),
    ).toEqual({});
  });

  it('reads since and until as the words they were written in, either one alone, and never refuses them', () => {
    expect(weavesV2QuerySchema.parse({ since: '1 AH', until: '10 AH' })).toEqual({
      since: '1 AH',
      until: '10 AH',
    });
    expect(weavesV2QuerySchema.parse({ until: '610 CE' })).toEqual({ until: '610 CE' });
    // Whether the words are a year is for `readYearRange`, so that the page can say so and open.
    expect(weavesV2QuerySchema.parse({ since: 'soon', until: '' })).toEqual({
      since: 'soon',
      until: '',
    });
  });

  it('reads everyone=1 for everyone’s events, and writes it after the years; any other value is not read', () => {
    expect(weavesV2QuerySchema.parse({ period: A, everyone: '1' })).toEqual({
      period: A,
      everyone: '1',
    });
    expect(weavesV2QuerySchema.parse({ period: A, everyone: '0' })).toEqual({ period: A });
    expect(weavesV2QuerySchema.parse({ everyone: 'yes' })).toEqual({});
    const href = hrefs.weavesV2(null, {
      entities: [A],
      since: '1 AH',
      everyone: true,
      dates: 'ce',
    });
    expect(href).toBe(`/weaves/v2?entities=${A}&since=1%20AH&everyone=1&dates=ce`);
    expect(
      weavesV2QuerySchema.parse(Object.fromEntries(new URL(href, 'https://x').searchParams)),
    ).toMatchObject({ everyone: '1' });
    expect(hrefs.weavesV2(null, { period: A })).not.toContain('everyone');
  });

  it('still does not read the from and to of the current weave, beside the years', () => {
    expect(weavesV2QuerySchema.parse({ from: '10', to: '20', since: '1 AH' })).toEqual({
      since: '1 AH',
    });
    expect(weavesV2QuerySchema.parse({ from: '10', to: '20' })).toEqual({});
  });

  it('refuses what is not a life, a period, a published release or a bounded list', () => {
    expect(weavesV2QuerySchema.safeParse({ entities: 'ali' }).success).toBe(false);
    expect(weavesV2QuerySchema.safeParse({ period: 'meccan' }).success).toBe(false);
    expect(weavesV2QuerySchema.safeParse({ release: 'preview' }).success).toBe(false);
    expect(weavesV2QuerySchema.safeParse({ release: '0' }).success).toBe(false);
    const many = Array.from(
      { length: 21 },
      (_, n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    );
    expect(weavesV2QuerySchema.safeParse({ entities: many.join(',') }).success).toBe(false);
  });

  it('has the same view parameters as the current weave', () => {
    const view = {
      cursor: `event:${A}`,
      shared: '1',
      bands: 'hadith',
      view: 'list',
      open: A,
      as: B,
    };
    expect(weavesV2QuerySchema.parse(view)).toEqual({
      cursor: { kind: 'event', eventId: A },
      shared: '1',
      bands: ['hadith'],
      view: 'list',
      open: A,
      as: B,
    });
    expect(weavesV2QuerySchema.safeParse({ ...view, as: 'nobody' }).success).toBe(false);
  });
});
