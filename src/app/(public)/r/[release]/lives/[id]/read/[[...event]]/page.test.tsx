import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { ReadingContents } from '@/server/public/reading';
import type { ReadingEvent } from '@/shared/model';

import ReadLifePage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({
  contents: vi.fn(),
  event: vi.fn(),
  progress: vi.fn(),
  alive: vi.fn(),
  lives: vi.fn(),
}));
vi.mock('@/client/components/reading-progress', () => ({
  ReadingProgress: (props: unknown) => {
    mocks.progress(props);
    return null;
  },
}));
vi.mock('../../../../open-link', async () => ({
  openLink: (await import('../../../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-life', () => ({
  getLifeContents: mocks.contents,
  getEventReading: mocks.event,
  getEventAlsoAlive: mocks.alive,
}));
vi.mock('@/server/public/current-lives', () => ({ getReleaseLives: mocks.lives }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/r/1/lives/a/read',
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
const FATIMAH = '00000000-0000-4000-8000-0000000000b2';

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
    entityType: 'person',
    honorificKey: null,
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

const entity = (id: string, name: string, arabic: string | null) => ({
  id,
  type: 'person' as const,
  name,
  arabic,
  honorificKey: null,
});
const ALI = entity(LIFE, 'ʿAlī', 'علي');
const ABU_BAKR = entity(OTHER, 'Abu Bakr', 'أبو بكر');
const DUELS = '00000000-0000-4000-8000-0000000000d2';
const SOURCE = {
  id: '00000000-0000-4000-8000-0000000000d1',
  kind: 'book' as const,
  title: 'al-Sīrah',
  author: 'Ibn Hishām',
  locator: 'p. 5',
  citationLocator: null,
  pdfHref: null,
  url: null,
  note: null,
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
    look: 'default',
    attachments: [],
    place: { id: OTHER, name: 'Badr', originalScriptName: 'بدر', approxLat: null, approxLon: null },
    timing: {
      start: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      end: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      status: 'bounded',
      basis: 'source',
      explanationId: null,
    },
    explanations: [],
    sources: [SOURCE],
    passages: [],
  },
  perspective: ALI,
  parts: [
    {
      entityId: LIFE,
      eventId: BADR,
      role: 'combatant',
      roleLabel: 'Held the line',
      headline: 'Stood firm at the centre',
      narrativeHtml: '<p>He stood firm.</p>',
      sources: [{ ...SOURCE, id: '00000000-0000-4000-8000-0000000000d3', title: 'Lecture' }],
    },
  ],
  dates: { ah: 'Ramaḍān 2 AH', ce: 'March 624 CE' },
  dateWordings: [],
  dateSources: [],
  age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' },
  claims: [
    {
      kind: 'date',
      dates: { ah: 'Ramaḍān 2 AH', ce: 'March 624 CE' },
      basis: 'The sources date this event directly. Based on 2 dating rules.',
    },
    {
      kind: 'text',
      text: 'ʿAlī was alive and present',
      basis: 'Took part as Combatant, and taking part means being alive during the event.',
    },
    { kind: 'age', age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' }, basis: 'Worked out.' },
  ],
  readAs: [ALI, ABU_BAKR],
  within: [
    {
      id: DUELS,
      title: 'The opening single combats',
      years: { ah: '2 AH', ce: '624 CE' },
      people: [ABU_BAKR],
      participants: 3,
      takenPartIn: true,
    },
  ],
  comparisons: [
    {
      id: HIJRA,
      title: 'The Hijra',
      answer: 'after',
      words: { head: 'Before Battle of Badr.', detail: 'The Hijra begins before it.' },
    },
    {
      id: UHUD,
      title: 'Battle of Uḥud',
      answer: 'unknown',
      words: { head: 'Battle of Uḥud: order not known.', detail: 'No rule decides it.' },
    },
  ],
  participants: {
    items: [
      { entityId: OTHER, eventId: BADR, role: 'companion', roleLabel: 'Companion', headline: null },
    ],
    entities: [ABU_BAKR],
    total: 9,
    nextCursor: 'next',
  },
  composition: {
    people: 8,
    groups: 1,
    roles: [
      { role: 'companion', roleLabel: 'Companion', count: 5 },
      { role: 'combatant', roleLabel: 'Combatant', count: 4 },
    ],
  },
};

const render = async (
  params: { release?: string; id?: string; event?: string[] },
  search: { order?: string; as?: string; dates?: string; notice?: string } = {},
) =>
  renderToStaticMarkup(
    await ReadLifePage({
      params: Promise.resolve({ release: '4', id: LIFE, ...params }),
      searchParams: Promise.resolve(search),
    }),
  );

const lifeRow = (id: string, name: string) => ({
  id,
  name,
  arabic: undefined,
  honorific: undefined,
  entityType: 'person',
  honorificKey: null,
  events: 3,
  lifespan: { ah: '23 BH–11 AH', ce: '605–632 CE' },
  aliases: [],
});

describe('the reading page', () => {
  beforeEach(() => {
    mocks.contents.mockReset().mockResolvedValue(contents);
    mocks.event.mockReset().mockResolvedValue(reading);
    mocks.progress.mockReset();
    mocks.alive.mockReset().mockResolvedValue([lifeRow(FATIMAH, 'Fāṭimah')]);
    mocks.lives.mockReset().mockResolvedValue({
      release: 4,
      tabs: [{ type: 'person', lives: [lifeRow(LIFE, 'ʿAlī'), lifeRow(OTHER, 'Abu Bakr')] }],
    });
  });

  it('shows an event as an article, with its own part before the shared story', async () => {
    const html = await render({ event: [BADR] }, { order: 'time' });
    expect(mocks.contents).toHaveBeenCalledWith(4, LIFE, 'time');
    expect(mocks.event).toHaveBeenCalledWith(4, BADR, LIFE, LIFE);
    expect(html).toContain('<h1');
    expect(html).toContain('Battle of Badr');
    expect(html).toContain('The Medinan years · event 2 of 4');
    expect(html.indexOf('Their part · Held the line')).toBeGreaterThan(-1);
    expect(html.indexOf('He stood firm.')).toBeLessThan(html.indexOf('They met at the wells'));
    expect(html.indexOf('They met at the wells')).toBeLessThan(html.indexOf('Ibn Hishām'));
    expect(html.indexOf('Ibn Hishām')).toBeLessThan(html.indexOf('Others at Battle of Badr'));
  });

  it('links a chapter heading to the chapter’s own page, read as this life', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toMatch(
      new RegExp(
        `<h3[^>]*><a[^>]*href="/r/4/events/${PHASE}\\?as=${LIFE}"[^>]*>The Medinan years</a>`,
      ),
    );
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

  it('numbers the claims behind the date, the part, and the age', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('How we know');
    expect(html).toContain('ʿAlī was alive and present');
    expect(html).toContain('taking part means being alive during the event.');
    expect(html.match(/claimNumber/g)).toHaveLength(3);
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
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${HIJRA}?order=time"`);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${UHUD}?order=time"`);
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
    expect(html).toContain('Show 8 more');
    expect(html).toContain('Showing 1 of 9');
  });

  it('offers "Compare with…" for the life, from the event being read', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain(`href="/r/4/compare?entities=${LIFE}&amp;event=${BADR}"`);
    expect(html).toContain('Compare with…');
  });

  it('reads as the life by default, as someone else when asked, and as everyone for `everyone`', async () => {
    await render({ event: [BADR] });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, LIFE, LIFE);
    await render({ event: [BADR] }, { as: OTHER });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, OTHER, LIFE);
    await render({ event: [BADR] }, { as: 'everyone' });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, null, LIFE);
    // Anything else is the default.
    await render({ event: [BADR] }, { as: 'not-an-id' });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, LIFE, LIFE);
  });

  it('offers the other readings as links on this page, and marks the one in view', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('aria-label="Read this event as"');
    expect(html).toMatch(/aria-current="true"[^>]*>(<span[^>]*>ʿAlī<\/span>)/);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${BADR}?order=time&amp;as=${OTHER}"`);
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${BADR}?order=time&amp;as=everyone"`);
    expect(html).toContain(`href="/r/4/events/${BADR}/people?life=${LIFE}"`);
    expect(html).toContain('Someone else…');
    expect(html).toContain('Everyone');
  });

  it('does not carry who it is read as to the other events of the life', async () => {
    const html = await render({ event: [BADR] }, { as: OTHER });
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${HIJRA}?order=time"`);
    expect(html).not.toContain(`/read/${HIJRA}?order=time&amp;as=`);
    expect(html).not.toContain(`/read/${UHUD}?order=time&amp;as=`);
  });

  it('lists the events inside this one, opening the life’s own reading of one it takes part in', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('Within this event');
    expect(html).toContain('The opening single combats');
    expect(html).toContain('its own event, placed inside Battle of Badr');
    expect(html).toContain('Open ›');
    expect(html).toContain('and 2 more');
    // ʿAlī leads and takes part, so it stays in his reading.
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${DUELS}?order=time"`);
  });

  it('opens a sub-event the perspective takes no part in as the event on its own', async () => {
    mocks.event.mockResolvedValue({
      ...reading,
      within: reading.within.map((sub) => ({ ...sub, takenPartIn: false })),
    });
    expect(await render({ event: [BADR] })).toContain(`href="/r/4/events/${DUELS}"`);
  });

  it('has the sources of the part apart from the sources of the event', async () => {
    const html = await render({ event: [BADR] });
    expect(html.indexOf('Sources for their part')).toBeGreaterThan(-1);
    expect(html.indexOf('Sources for their part')).toBeLessThan(html.indexOf('Lecture'));
    expect(html.indexOf('Lecture')).toBeLessThan(html.indexOf('Sources for the event'));
    expect(html.indexOf('Sources for the event')).toBeLessThan(html.indexOf('al-Sīrah'));
  });

  it('compares the event with its neighbours, in plain words and never as a guess', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('Before or after?');
    expect(html).toContain('Compare Battle of Badr with');
    expect(html).toContain('Before Battle of Badr.');
    // The first tab is shown; the answer for the other is a tab away.
    expect(html).not.toContain('order not known');
  });

  it('shows no one’s part, and no comparison, when read as everyone', async () => {
    mocks.event.mockResolvedValue({
      ...reading,
      perspective: null,
      parts: [],
      age: null,
      comparisons: [],
      claims: reading.claims.slice(0, 1),
    });
    const html = await render({ event: [BADR] }, { as: 'everyone' });
    expect(html).not.toContain('Their part');
    expect(html).not.toContain('Before or after?');
    expect(html).toContain('Everyone at Battle of Badr');
    expect(html).toContain('aria-label="Read this event as"');
  });

  it('keeps the time, the title and the story the same as someone else', async () => {
    mocks.event.mockResolvedValue({ ...reading, perspective: ABU_BAKR, parts: [] });
    const html = await render({ event: [BADR] }, { as: OTHER });
    for (const same of ['Battle of Badr', 'They met at the wells', 'Ramaḍān 2 AH', 'Ibn Hishām']) {
      expect(html).toContain(same);
    }
  });

  it('titles the page with the event and the life', async () => {
    const params = Promise.resolve({ release: '4', id: LIFE, event: [BADR] });
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({
      title: titled('Battle of Badr', 'The life of ʿAlī').title,
    });
    // An event the life does not have opens at its first, which is what the page shows.
    const unknown = Promise.resolve({
      release: '4',
      id: LIFE,
      event: ['00000000-0000-4000-8000-0000000000ff'],
    });
    expect(await generateMetadata({ params: unknown, searchParams: Promise.resolve({}) })).toEqual({
      title: titled('The Hijra', 'The life of ʿAlī').title,
    });
    mocks.contents.mockResolvedValue(null);
    expect(await generateMetadata({ params, searchParams: Promise.resolve({}) })).toEqual({});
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

  it('saves the place in the life’s time order, which is what the home page counts', async () => {
    await render({ event: [BADR] });
    expect(mocks.progress).toHaveBeenLastCalledWith({
      release: 4,
      scope: 'life',
      id: LIFE,
      target: BADR,
      position: 2,
      title: 'Battle of Badr',
    });
  });

  it('saves the time-order position after reading in the author’s telling, not the position in the telling', async () => {
    const telling = {
      ...contents,
      order: 'telling' as const,
      chapters: [],
      items: [row(BADR, 'Battle of Badr'), row(UHUD, 'Battle of Uḥud')],
      unplaced: [],
    };
    mocks.contents.mockImplementation((_release: number, _life: string, order: string) =>
      Promise.resolve(order === 'telling' ? telling : contents),
    );
    await render({ event: [UHUD] }, { order: 'telling' });
    // Second in the telling, third of the four in time.
    expect(mocks.progress).toHaveBeenLastCalledWith(
      expect.objectContaining({ target: UHUD, position: 3 }),
    );
    expect(await render({ event: [BADR] }, { order: 'telling' })).toContain('1 of 2');
    expect(mocks.progress).toHaveBeenLastCalledWith(
      expect.objectContaining({ target: BADR, position: 2 }),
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

  it('keeps the rest of the query when it opens the life at its start', async () => {
    await expect(render({}, { as: LIFE, dates: 'ce', notice: 'edition' })).rejects.toThrow(
      `REDIRECT /r/4/lives/${LIFE}/read/${HIJRA}?as=${LIFE}&dates=ce&notice=edition`,
    );
  });

  it('offers the other order only to a life that has a telling', async () => {
    expect(await render({ event: [BADR] })).toContain('Author’s telling');
    mocks.contents.mockResolvedValue({ ...contents, hasTelling: false });
    expect(await render({ event: [BADR] })).not.toContain('Author’s telling');
  });

  it('opens the author’s telling when the address names no order, and time order when it asks', async () => {
    await render({ event: [BADR] });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'telling');
    await render({ event: [BADR] }, { order: 'sideways' });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'telling');
    await render({ event: [BADR] }, { order: 'time' });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'time');
  });

  it('reads an event the telling does not have in time order, when the address names no order', async () => {
    const telling = {
      ...contents,
      order: 'telling' as const,
      items: [row(UHUD, 'Battle of Uḥud')],
    };
    mocks.contents.mockImplementation((_release: number, _life: string, order: string) =>
      Promise.resolve(order === 'telling' ? telling : contents),
    );
    // The telling has Uḥud only: a link to Badr stays on Badr, in time order.
    const html = await render({ event: [BADR] });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'time');
    expect(html).toContain('Battle of Badr');
    expect(html).toContain(`href="/r/4/lives/${LIFE}/read/${HIJRA}?order=time"`);
    // A link with no event opens the telling at its start.
    await expect(render({})).rejects.toThrow(`REDIRECT /r/4/lives/${LIFE}/read/${UHUD}`);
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

  it('has a bar of its own: the switcher, the page turner, Compare with someone and Aa', async () => {
    const html = await render({ event: [BADR] });
    // The way home, the other lives to read, and the compare chooser opened at this event.
    expect(html).toContain('aria-label="Home"');
    expect(html).toContain('Read another life');
    expect(html).toContain(
      `href="/r/4/compare?entities=${LIFE}&amp;event=${BADR}">Compare with someone`,
    );
    expect(html).toContain('Reading settings');
    expect(html).toContain('2 of 4');
  });

  it('has the phone’s compact bar: back, the life’s name, + Compare, a menu with Aa, and ‹ Contents › at the foot', async () => {
    const html = await render({ event: [BADR] });
    expect(html).toContain('>+ Compare</a>');
    expect(html).toMatch(/<button[^>]*aria-label="Reading menu"/);
    const bottom = html.slice(html.indexOf('aria-label="Turn the page"'));
    expect(bottom).toContain('Contents · 2 / 4');
    // The thin slider says where the event is, in one image.
    expect(html).toContain('role="img" aria-label="Event 2 of 4, in The Medinan years"');
  });

  it('shows where the event sits in the life, marking the event’s own chapter', async () => {
    const html = await render({ event: [BADR] });
    const section = html.slice(html.indexOf('Where this sits in the life'));
    expect(section.indexOf('The Medinan years')).toBeGreaterThan(-1);
    expect(section.indexOf('You are here')).toBeGreaterThan(section.indexOf('The Medinan years'));
    expect(section).toContain('aria-current="location"');
    expect(section).toContain('<span class="date-ce">624 CE</span>');
    // The events in no chapter, and the undated one, are the last band.
    expect(section.indexOf('Not placed in a chapter')).toBeGreaterThan(
      section.indexOf('The Medinan years'),
    );
  });

  it('puts the timeline and Also alive then before How we know when, and the sources last', async () => {
    const html = await render({ event: [BADR] });
    const order = [
      'Where this sits in the life',
      'Also alive then',
      'How we know when',
      'Sources for their part',
    ].map((heading) => html.indexOf(heading));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('names who was alive then, each linking to the weave of both lives at this event', async () => {
    const html = await render({ event: [BADR] });
    expect(mocks.alive).toHaveBeenCalledWith(4, BADR, LIFE);
    expect(html).toContain('Fāṭimah');
    expect(html).toContain(
      `href="/r/4/weave?entities=${LIFE},${FATIMAH}&amp;mode=lanes&amp;cursor=event:${BADR}"`,
    );
    expect(html).toContain('+ Weave');
  });

  it('leaves Also alive then out when no one is entailed to have been', async () => {
    mocks.alive.mockResolvedValue([]);
    expect(await render({ event: [BADR] })).not.toContain('Also alive then');
  });

  it('leaves out the part box when the part has neither a headline nor an account, and keeps the switcher', async () => {
    const [part] = reading.parts;
    mocks.event.mockResolvedValue({
      ...reading,
      parts: part === undefined ? [] : [{ ...part, headline: null, narrativeHtml: null }],
    });
    const html = await render({ event: [BADR] });
    expect(html).not.toContain('Their part');
    expect(html).not.toContain('Held the line');
    expect(html).toContain('aria-label="Read this event as"');
    // With only a headline, or only an account, the box stays.
    mocks.event.mockResolvedValue({
      ...reading,
      parts: part === undefined ? [] : [{ ...part, headline: null }],
    });
    expect(await render({ event: [BADR] })).toContain('Their part · Held the line');
  });
});
