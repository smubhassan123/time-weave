import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ReadingContents, ReadingEvent } from '@/server/public/reading';

import ReadLifePage from './page';

const mocks = vi.hoisted(() => ({ contents: vi.fn(), event: vi.fn() }));
vi.mock('@/server/public/read-life', () => ({
  getLifeContents: mocks.contents,
  getLifeEvent: mocks.event,
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (href: string) => {
    throw new Error(`REDIRECT ${href}`);
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const LIFE = '00000000-0000-4000-8000-0000000000a1';
const [HIJRA, BADR, UHUD, UNDATED] = [1, 2, 3, 4].map(
  (n) => `0000000${String(n)}-0000-4000-8000-000000000000`,
) as [string, string, string, string];
const PHASE = '00000000-0000-4000-8000-0000000000c1';
const OTHER = '00000000-0000-4000-8000-0000000000b1';

const row = (id: string, title: string, chapterId: string | null = null) => ({
  id,
  chapterId,
  title,
  years: { ah: '2 AH', ce: '624 CE' },
});

const contents: ReadingContents = {
  release: 4,
  life: {
    id: LIFE,
    name: 'ʿAlī',
    arabic: 'علي',
    honorific: undefined,
    ...{},
  },
  order: 'time',
  hasTelling: true,
  chapters: [{ id: PHASE, title: 'The Medinan years', years: { ah: '1–11 AH', ce: '622–632 CE' } }],
  items: [
    row(HIJRA, 'The Hijra'),
    row(BADR, 'Battle of Badr', PHASE),
    row(UHUD, 'Battle of Uḥud', PHASE),
  ],
  unplaced: [{ id: UNDATED, chapterId: null, title: 'A saying', years: null }],
};

const reading: ReadingEvent = {
  release: 4,
  event: {
    id: BADR,
    slug: 'badr',
    title: 'Battle of Badr',
    titleAr: 'غزوة بدر',
    kind: 'momentary',
    displayClass: 'event',
    summary: 'The first great battle',
    bodyHtml: '<p>They met at the wells of <a class="mention" href="/x">Badr</a>.</p>',
    place: { id: OTHER, name: 'Badr', originalScriptName: 'بدر', approxLat: null, approxLon: null },
    timing: {
      start: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      end: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      status: 'bounded',
      basis: 'source',
      explanationId: null,
    },
    explanations: [],
    sources: [
      {
        id: '00000000-0000-4000-8000-0000000000d1',
        kind: 'book',
        title: 'al-Sīrah',
        author: 'Ibn Hishām',
        locator: 'p. 5',
        url: null,
        note: null,
      },
    ],
  },
  parts: [
    {
      entityId: LIFE,
      eventId: BADR,
      role: 'combatant',
      roleLabel: 'Held the line',
      headline: 'Stood firm at the centre',
      narrativeHtml: '<p>He stood firm.</p>',
      sources: [],
    },
  ],
  dates: { ah: 'Ramaḍān 2 AH', ce: 'March 624 CE' },
  age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' },
  datingRules: 2,
  others: {
    total: 9,
    shown: [
      { id: OTHER, name: 'Abu Bakr', arabic: 'أبو بكر', honorific: undefined, role: 'Companion' },
    ],
  },
};

const render = async (
  params: { release?: string; id?: string; event?: string[] },
  search: { order?: string } = {},
) =>
  renderToStaticMarkup(
    await ReadLifePage({
      params: Promise.resolve({ release: '4', id: LIFE, ...params }),
      searchParams: Promise.resolve(search),
    }),
  );

describe('the reading page', () => {
  beforeEach(() => {
    mocks.contents.mockReset().mockResolvedValue(contents);
    mocks.event.mockReset().mockResolvedValue(reading);
  });

  it('shows an event as an article, with its own part before the shared story', async () => {
    const html = await render({ event: [BADR] });
    expect(mocks.contents).toHaveBeenCalledWith(4, LIFE, 'time');
    expect(mocks.event).toHaveBeenCalledWith(4, LIFE, BADR);
    expect(html).toContain('<h1');
    expect(html).toContain('Battle of Badr');
    expect(html).toContain('The Medinan years · event 2 of 4');
    expect(html.indexOf('Their part · Held the line')).toBeGreaterThan(-1);
    expect(html.indexOf('He stood firm.')).toBeLessThan(html.indexOf('They met at the wells'));
    expect(html.indexOf('They met at the wells')).toBeLessThan(html.indexOf('Ibn Hishām'));
    expect(html.indexOf('Ibn Hishām')).toBeLessThan(html.indexOf('9 others shared this moment'));
  });

  it('shows the dates in both calendars, and the age in both year types for CSS to choose', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('<span class="date-ah">Ramaḍān 2 AH</span>');
    expect(html).toContain('<span class="date-ce">March 624 CE</span>');
    expect(html).toContain('<span class="age-lunar">Age 52 to 54</span>');
    expect(html).toContain('<span class="age-solar">Age 50 to 52</span>');
    expect(html).toContain('How do we know when?');
    expect(html).toContain('The sources date this event directly. Based on 2 dating rules.');
  });

  it('isolates the Arabic title and place, and sets a drop cap on the story', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toMatch(/<bdi lang="ar" dir="rtl"[^>]*>غزوة بدر<\/bdi>/);
    expect(html).toMatch(/<bdi lang="ar" dir="rtl"[^>]*>بدر<\/bdi>/);
    expect(html).toMatch(/class="[^"]*dropCap[^"]*"/);
  });

  it('numbers the position in the reading order, and links the neighbours', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('2 of 4');
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${HIJRA}"`);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${UHUD}"`);
    expect(html).toContain('Tip: the ← and → keys turn the page.');
  });

  it('lists the undated events after the others, labelled, without a date', async () => {
    const html = await render({ event: [BADR] });
    expect(html.indexOf('Undated · order only')).toBeGreaterThan(html.indexOf('Battle of Uḥud'));
    expect(html).toContain('A saying');
    expect(html).toContain('Contents · 2 / 4');
  });

  it('leaves the read marks to the browser: the server HTML says only what is being read', async () => {
    const html = await render({ event: [BADR] });
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
    expect(html).toContain('1 of 4 read · progress kept on this device');
  });

  it('weaves another life in through the weave link of the release', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain(
      `href="/r/4/weave?entities=${LIFE},${OTHER}&amp;mode=lanes&amp;cursor=event:${BADR}"`,
    );
    expect(html).toContain('and 8 more');
  });

  it('offers "Compare with…" for the life, from the event being read', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain(`href="/r/4/compare?entities=${LIFE}&amp;event=${BADR}">Compare with…`);
  });

  it('opens the life at its first event when no event is named', async () => {
    await expect(render({})).rejects.toThrow(`REDIRECT /r/4/lives/${LIFE}/read/${HIJRA}`);
  });

  it('opens the life at its start when the event is not one of its events', async () => {
    await expect(render({ event: ['00000000-0000-4000-8000-0000000000ff'] })).rejects.toThrow(
      `REDIRECT /r/4/lives/${LIFE}/read/${HIJRA}`,
    );
  });

  it('keeps the author’s telling in every link of that order', async () => {
    mocks.contents.mockResolvedValue({ ...contents, order: 'telling' });
    const html = await render({ event: [BADR] }, { order: 'telling' });
    expect(mocks.contents).toHaveBeenCalledWith(4, LIFE, 'telling');
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${HIJRA}?order=telling"`);
    await expect(render({}, { order: 'telling' })).rejects.toThrow(
      `REDIRECT /r/4/lives/${LIFE}/read/${HIJRA}?order=telling`,
    );
  });

  it('offers the other order only to a life that has a telling', async () => {
    expect(await render({ event: [BADR] })).toContain('Author’s telling');
    mocks.contents.mockResolvedValue({ ...contents, hasTelling: false });
    expect(await render({ event: [BADR] })).not.toContain('Author’s telling');
  });

  it('asks for time order when the query names anything else', async () => {
    await render({ event: [BADR] }, { order: 'sideways' });
    expect(mocks.contents).toHaveBeenCalledWith(4, LIFE, 'time');
  });

  it('is not found for an unknown release, life, or event data, and for a bad address', async () => {
    mocks.contents.mockResolvedValue(null);
    await expect(render({ event: [BADR] })).rejects.toThrow('NOT_FOUND');
    mocks.contents.mockResolvedValue(contents);
    mocks.event.mockResolvedValue(null);
    await expect(render({ event: [BADR] })).rejects.toThrow('NOT_FOUND');
    await expect(render({ release: '0' })).rejects.toThrow('NOT_FOUND');
    await expect(render({ id: 'not-an-id' })).rejects.toThrow('NOT_FOUND');
    await expect(render({ event: [HIJRA, BADR] })).rejects.toThrow('NOT_FOUND');
  });

  it('says so, instead of failing, for a life with no events', async () => {
    mocks.contents.mockResolvedValue({ ...contents, items: [], unplaced: [] });
    const html = await render({});
    expect(html).toContain('This life has no events to read in this release yet.');
    expect(mocks.event).not.toHaveBeenCalled();
  });
});
