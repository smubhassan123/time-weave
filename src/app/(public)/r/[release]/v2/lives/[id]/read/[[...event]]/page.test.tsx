import { Suspense } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { InThisLife } from '@/client/components/in-this-life';
import { titled } from '@/client/components/page-title';
import { ReaderV2Bar } from '@/client/components/reader-v2-bar';
import { ReaderV2Crumbs } from '@/client/components/reader-v2-layout';
import type { ReadingEvent } from '@/shared/model';

import {
  BADR,
  DUELS,
  ABU_BAKR,
  ALI,
  FATIMAH,
  HIJRA,
  LIFE,
  OTHER,
  UHUD,
  UNDATED,
  PHASE,
  contents,
  lifeRow,
  reading,
} from '../../../../../testing/reading-fixtures';

import { EventArticle, EventPeople, EventSources } from './event-parts';
import ReadLifeV2Page, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({
  contents: vi.fn(),
  event: vi.fn(),
  progress: vi.fn(),
  lives: vi.fn(),
}));
vi.mock('@/client/components/reading-progress', () => ({
  ReadingProgress: (props: unknown) => {
    mocks.progress(props);
    return null;
  },
}));
vi.mock('../../../../../open-link', async () => ({
  openLink: (await import('../../../../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-life', () => ({
  getLifeContents: mocks.contents,
  getEventReading: mocks.event,
}));
vi.mock('@/server/public/current-lives', () => ({ getReleaseLives: mocks.lives }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/r/1/v2/lives/a/read',
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (href: string) => {
    throw new Error(`REDIRECT ${href}`);
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const PASSAGE = {
  id: '00000000-0000-4000-8000-0000000000e1',
  kind: 'quran' as const,
  reference: 'Al-Anfāl 8:9',
  relation: 'revealed_during' as const,
  translation: 'I will reinforce you with a thousand angels, following one another.',
};

const withPassage: ReadingEvent = {
  ...reading,
  event: { ...reading.event, passages: [PASSAGE] },
};

type Search = Record<string, string>;

/** Every element of a tree, as the page built it, whose type is `type`. */
function elementsOf(node: ReactNode, type: unknown): ReactElement<Record<string, never>>[] {
  if (Array.isArray(node)) {
    return node.flatMap((child: ReactNode) => elementsOf(child, type));
  }
  if (typeof node !== 'object' || node === null || !('props' in node)) {
    return [];
  }
  const element = node as ReactElement<Record<string, unknown>>;
  const props = Object.values(element.props).flatMap((value) =>
    typeof value === 'object' ? elementsOf(value as ReactNode, type) : [],
  );
  return [...(element.type === type ? [element] : []), ...props] as ReactElement<
    Record<string, never>
  >[];
}

const params = (more: { release?: string; id?: string; event?: string[] } = {}) =>
  Promise.resolve({ release: '4', id: LIFE, ...more });

/** The page: the frame the page waits to draw. */
const renderPage = async (more: { event?: string[] } = {}, search: Search = {}) =>
  renderToStaticMarkup(
    await ReadLifeV2Page({ params: params(more), searchParams: Promise.resolve(search) }),
  );

/** The parts that wait for the event, drawn as they are once it has arrived. */
const renderEvent = async (event: ReadingEvent | null = reading) => {
  const promise = Promise.resolve(event);
  const place = { release: 4, lifeId: LIFE, order: 'time' as const, v2: true };
  const turns = {
    previous: { title: 'The Hijra', href: '/previous' },
    next: { title: 'Battle of Uḥud', href: '/next' },
  };
  return {
    article: renderToStaticMarkup(
      await EventArticle({
        reading: promise,
        place,
        turns,
      }),
    ),
    people: renderToStaticMarkup(await EventPeople({ reading: promise, place })),
    sources: renderToStaticMarkup(await EventSources({ reading: promise })),
  };
};

describe('reader v2’s page', () => {
  beforeEach(() => {
    mocks.contents.mockReset().mockResolvedValue(contents);
    mocks.event.mockReset().mockResolvedValue(withPassage);
    mocks.progress.mockReset();
    mocks.lives.mockReset().mockResolvedValue({
      release: 4,
      tabs: [{ type: 'person', lives: [lifeRow(LIFE, 'ʿAlī'), lifeRow(OTHER, 'Abu Bakr')] }],
    });
  });

  it('reads the same way v1 opens: the author’s telling by default, `order` and `as` as written', async () => {
    await renderPage({ event: [BADR] });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'telling');
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, LIFE, LIFE);
    await renderPage({ event: [BADR] }, { order: 'time', as: OTHER });
    expect(mocks.contents).toHaveBeenLastCalledWith(4, LIFE, 'time');
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, OTHER, LIFE);
    // Reader v2 has no "everyone": it reads as the life, as an address with no `as` does.
    await renderPage({ event: [BADR] }, { as: 'everyone' });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, LIFE, LIFE);
  });

  it('reads the event once, for the article and for the sources', async () => {
    await renderPage({ event: [BADR] });
    expect(mocks.event).toHaveBeenCalledTimes(1);
  });

  it('opens the life at its first event in v2, keeping the rest of the query', async () => {
    await expect(renderPage({}, { order: 'time', dates: 'ce' })).rejects.toThrow(
      `REDIRECT /r/4/v2/lives/${LIFE}/read/${HIJRA}?order=time&dates=ce`,
    );
    await expect(renderPage({ event: ['00000000-0000-4000-8000-0000000000ff'] })).rejects.toThrow(
      `REDIRECT /r/4/v2/lives/${LIFE}/read/${HIJRA}`,
    );
  });

  it('is not found for an unknown life, a bad address, or a path of two events', async () => {
    mocks.contents.mockResolvedValue(null);
    await expect(renderPage({ event: [BADR] })).rejects.toThrow('NOT_FOUND');
    await expect(
      ReadLifeV2Page({ params: params({ id: 'not-an-id' }), searchParams: Promise.resolve({}) }),
    ).rejects.toThrow('NOT_FOUND');
    mocks.contents.mockResolvedValue(contents);
    await expect(renderPage({ event: [HIJRA, BADR] })).rejects.toThrow('NOT_FOUND');
  });

  it('says so for a life with no events', async () => {
    mocks.contents.mockResolvedValue({ ...contents, items: [], unplaced: [] });
    expect(await renderPage()).toContain('This life has no events to read in this release yet.');
  });

  it('keeps crawlers off v2 while it duplicates v1', async () => {
    const metadata = await generateMetadata({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({}),
    });
    expect(metadata.robots).toEqual({ index: false, follow: true });
    // A page that does not exist has no title, and is still not for crawlers.
    mocks.contents.mockResolvedValue(null);
    const none = await generateMetadata({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({}),
    });
    expect(none.robots).toEqual({ index: false, follow: true });
  });

  it('titles the page with the event and the life, as v1 does', async () => {
    expect(
      await generateMetadata({
        params: params({ event: [BADR] }),
        searchParams: Promise.resolve({}),
      }),
    ).toMatchObject({ title: titled('Battle of Badr', 'The life of ʿAlī').title });
  });

  it('keeps the breadcrumb: Lives, the life with its list, the event, and the way back to v1', async () => {
    const html = await renderPage({ event: [BADR] }, { order: 'time', as: OTHER });
    expect(html).toMatch(/<nav[^>]*aria-label="You are here"/);
    expect(html).toContain('href="/lives">Lives</a>');
    expect(html).toContain('Read another life');
    expect(html).toMatch(/aria-current="page">Battle of Badr</);
    // Choosing a life in the list opens it in v2.
    expect(html).toContain(`href="/r/4/v2/lives/${OTHER}/read"`);
    expect(html).toContain(
      `href="/r/4/lives/${LIFE}/read/${BADR}?order=time&amp;as=${OTHER}">Open the older reader`,
    );
    // The site header, the phone tab bar and the reading bar are not this page's.
    expect(html).not.toContain('Compare with someone');
    expect(html).not.toContain('Reading settings');
  });

  it('has Aa and Share in the breadcrumb row, and its share offers no pinned edition', async () => {
    const html = await renderPage({ event: [BADR] });
    const crumbs = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect(crumbs).toContain('>Aa</span>');
    expect(crumbs).toContain('>Display settings</span>');
    expect(crumbs).toContain('>Share</button>');
    expect(crumbs).toContain('Share this view');
    expect(html).not.toContain('Keep this exact edition');
  });

  it('tells the share dialog whose part the link reads: the life by default, else who `as` names', async () => {
    const readAsOf = async (search: Search) => {
      const page = await ReadLifeV2Page({
        params: params({ event: [BADR] }),
        searchParams: Promise.resolve(search),
      });
      const crumbs: { readAs?: string } | undefined = elementsOf(page, ReaderV2Crumbs)[0]?.props;
      return crumbs?.readAs;
    };
    expect(await readAsOf({})).toBe('ʿAlī');
    expect(await readAsOf({ as: OTHER })).toBe('Abu Bakr');
  });

  it('keeps the side column and the page keys while the article waits, and saves the place', async () => {
    const html = await renderPage({ event: [BADR] });
    // The article streams: what is drawn first is its spinner, in a boundary of its own.
    expect(html).toContain('role="status"');
    expect(html).not.toContain('<h1');
    expect(html).toContain('href="/how-dates-work">How dates work ›</a>');
    expect(mocks.progress).toHaveBeenLastCalledWith({
      release: 4,
      scope: 'life',
      id: LIFE,
      target: BADR,
      position: 2,
      title: 'Battle of Badr',
    });
  });

  it('waits for the event in boundaries of its own, new for each event, and links the turns in v2', async () => {
    mocks.contents.mockResolvedValue({ ...contents, order: 'time' });
    const page = await ReadLifeV2Page({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({ order: 'time' }),
    });
    const article = elementsOf(page, EventArticle)[0];
    expect(article?.props.place).toEqual({ release: 4, lifeId: LIFE, order: 'time', v2: true });
    expect(article?.props.turns).toEqual({
      previous: { title: 'The Hijra', href: `/r/4/v2/lives/${LIFE}/read/${HIJRA}?order=time` },
      next: { title: 'Battle of Uḥud', href: `/r/4/v2/lives/${LIFE}/read/${UHUD}?order=time` },
    });
    const boundaries = elementsOf(page, Suspense);
    expect(boundaries).toHaveLength(2);
    expect(boundaries.map((boundary) => boundary.key)).toEqual([
      `${BADR}-${LIFE}`,
      `${BADR}-${LIFE}`,
    ]);
    expect(elementsOf(page, EventSources)).toHaveLength(1);
    expect(elementsOf(page, EventPeople)).toHaveLength(1);
  });

  it('puts the people of the event between the "In this life" card and the sources', async () => {
    const page = await ReadLifeV2Page({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({}),
    });
    const [boundary] = elementsOf(page, Suspense).filter(
      (candidate) => elementsOf(candidate, EventPeople).length > 0,
    );
    const inside = Array.isArray(boundary?.props.children) ? boundary.props.children : [];
    expect(inside.map((child: ReactElement) => child.type)).toEqual([EventPeople, EventSources]);
    // An address that names someone not offered still reads as them.
    await renderPage({ event: [BADR] }, { as: FATIMAH });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, FATIMAH, LIFE);
  });
});

describe('reader v2’s "In this life" card', () => {
  beforeEach(() => {
    mocks.contents.mockReset().mockResolvedValue(contents);
    mocks.event.mockReset().mockResolvedValue(withPassage);
    mocks.lives.mockReset().mockResolvedValue({ release: 4, tabs: [] });
  });

  const cardOf = async (more: { event?: string[] }, search: Search = {}) => {
    const page = await ReadLifeV2Page({
      params: params(more),
      searchParams: Promise.resolve(search),
    });
    return elementsOf(page, InThisLife)[0];
  };

  it('comes first in the side column, above the sources and outside their boundary', async () => {
    const html = await renderPage({ event: [BADR] });
    expect(html).toContain('In this life');
    expect(html.indexOf('In this life')).toBeLessThan(html.indexOf('How dates work'));
    const page = await ReadLifeV2Page({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({}),
    });
    const inside = elementsOf(page, Suspense).flatMap((boundary) =>
      elementsOf(boundary, InThisLife),
    );
    expect(inside).toHaveLength(0);
  });

  it('gives the phone’s reading bar the same card and the events either side', async () => {
    const page = await ReadLifeV2Page({
      params: params({ event: [BADR] }),
      searchParams: Promise.resolve({}),
    });
    const [bar] = elementsOf(page, ReaderV2Bar);
    const card = await cardOf({ event: [BADR] });
    expect(bar?.props.life).toEqual(card?.props);
    expect(bar?.props.turns).toEqual({
      previous: expect.objectContaining({ href: card?.props.previousHref }) as unknown,
      next: expect.objectContaining({ href: card?.props.nextHref }) as unknown,
    });
  });

  it('starts again for each event, so the new event’s period is the open one', async () => {
    expect((await cardOf({ event: [BADR] }))?.key).toBe(BADR);
    expect((await cardOf({ event: [UHUD] }))?.key).toBe(UHUD);
  });

  it('links the weave of this life with this event in view', async () => {
    const card = await cardOf({ event: [BADR] });
    expect(card?.props.weaveHref).toBe(`/weaves/v2?entities=${LIFE}&cursor=event:${BADR}`);
    expect(card?.props.lifeName).toBe('ʿAlī');
  });

  it('counts N of M in time order and links the neighbours in v2, in the order read', async () => {
    mocks.contents.mockResolvedValue({ ...contents, order: 'time' });
    const card = await cardOf({ event: [BADR] }, { order: 'time' });
    expect(card?.props).toMatchObject({
      position: 2,
      total: 4,
      order: 'time',
      currentId: BADR,
      previousHref: `/r/4/v2/lives/${LIFE}/read/${HIJRA}?order=time`,
      nextHref: `/r/4/v2/lives/${LIFE}/read/${UHUD}?order=time`,
    });
  });

  it('has no previous event at the first and no next at the last', async () => {
    mocks.contents.mockResolvedValue({ ...contents, order: 'time' });
    expect((await cardOf({ event: [HIJRA] }))?.props).toMatchObject({
      previousHref: null,
      nextHref: `/r/4/v2/lives/${LIFE}/read/${BADR}?order=time`,
    });
    expect((await cardOf({ event: [UNDATED] }))?.props).toMatchObject({
      position: 4,
      nextHref: null,
    });
  });

  it('gives the events in the order read, each linked in v2, and the ones no chapter holds', async () => {
    const card = await cardOf({ event: [BADR] });
    const props = card?.props as unknown as {
      items: { id: string; chapterId: string | null; href: string }[];
      unplaced: { id: string }[];
      kind: string;
      headings: { id: string }[];
    };
    expect(props.items.map((item) => item.id)).toEqual([HIJRA, BADR, UHUD]);
    expect(props.kind).toBe('chapter');
    expect(props.items.map((item) => item.chapterId)).toEqual([null, PHASE, PHASE]);
    expect(props.items[1]?.href).toBe(`/r/4/v2/lives/${LIFE}/read/${BADR}?order=time`);
    expect(props.unplaced.map((item) => item.id)).toEqual([UNDATED]);
    expect(props.headings.map((heading) => heading.id)).toEqual([PHASE]);
  });

  it('opens the period of the event read and lists the events in no chapter apart', async () => {
    const html = await renderPage({ event: [BADR] });
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('The Medinan years');
    expect(html).toContain('Not placed in a chapter');
    expect(html).toMatch(/aria-current="step"[^>]*>Battle of Badr</);
  });
});

describe('reader v2’s main column', () => {
  it('has the title plate, the chips, their part, the story, the passages and the page turns, in that order', async () => {
    const { article } = await renderEvent(withPassage);
    const order = [
      '<h1',
      'Battle of Badr',
      'The first great battle',
      'Ramaḍān 2 AH',
      'Age 52 to 54',
      'Their part · Held the line',
      'Stood firm at the centre',
      'He stood firm.',
      'They met at the wells',
      'Revealed in this event',
      'Al-Anfāl 8:9',
      'Previous',
    ].map((text) => article.indexOf(text));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(article).toContain('Next ›');
    expect(article).toContain('href="/previous"');
    expect(article).toContain('href="/next"');
    // The place is a chip of its own.
    expect(article).toMatch(/<span class="[^"]*chip[^"]*">Badr/);
  });

  it('leaves out the eyebrow, the Arabic title and the link to how we know when', async () => {
    const { article } = await renderEvent();
    expect(article).not.toContain('غزوة بدر');
    expect(article).not.toContain('event 2 of 4');
    expect(article).not.toContain('How do we know when?');
    expect(article).not.toContain('href="#how"');
    // The place's own name in its script stays, as the chip shows it in v1.
    expect(article).toMatch(/<bdi lang="ar" dir="rtl"[^>]*>بدر<\/bdi>/);
  });

  it('shows none of what the board takes out of the reader', async () => {
    const { article, sources } = await renderEvent();
    const page = await (async () => {
      mocks.contents.mockResolvedValue(contents);
      mocks.event.mockResolvedValue(withPassage);
      return renderPage({ event: [BADR] });
    })();
    for (const html of [article, sources, page]) {
      for (const gone of [
        'Where this sits in the life',
        'Also alive then',
        'How we know',
        'Before or after?',
        'Compare with someone',
        'Others at',
        'Contents',
        'read · progress kept',
      ]) {
        expect(html).not.toContain(gone);
      }
    }
  });

  it('draws their part quietly, and leaves it out when it has neither a headline nor an account', async () => {
    const { article } = await renderEvent();
    expect(article).toMatch(/class="[^"]*partQuiet[^"]*"/);
    expect(article).toContain('He stood firm.');
    const [part] = reading.parts;
    const empty = {
      ...reading,
      parts: part === undefined ? [] : [{ ...part, headline: null, narrativeHtml: null }],
    };
    const without = (await renderEvent(empty)).article;
    expect(without).not.toContain('Their part');
    expect(without).not.toContain('Held the line');
    // With only a headline, or only an account, it stays.
    const headlineOnly = {
      ...reading,
      parts: part === undefined ? [] : [{ ...part, narrativeHtml: null }],
    };
    expect((await renderEvent(headlineOnly)).article).toContain('Their part · Held the line');
  });

  it('draws the passages as cards, with "Open ›" after the text and no clipping', async () => {
    const { article } = await renderEvent(withPassage);
    expect(article).toMatch(/class="[^"]*_cards_/);
    expect(article).toContain(`href="/r/4/passages/${PASSAGE.id}"`);
    const card = article.slice(article.indexOf('Al-Anfāl 8:9'));
    expect(card.indexOf('Al-Anfāl 8:9')).toBeLessThan(card.indexOf('a thousand angels'));
    expect(card.indexOf('a thousand angels')).toBeLessThan(card.indexOf('Open ›'));
  });

  it('keeps the order headings of the passages, as v1 does', async () => {
    const event: ReadingEvent = {
      ...reading,
      event: {
        ...reading.event,
        passages: [
          PASSAGE,
          { ...PASSAGE, id: '00000000-0000-4000-8000-0000000000e2', relation: 'about' },
        ],
      },
    };
    const { article } = await renderEvent(event);
    expect(article.indexOf('Revealed in this event')).toBeLessThan(
      article.indexOf('Passages about this event'),
    );
  });

  it('shows the events within it after the story, and the documents after the passages', async () => {
    const pdf = {
      assetId: '00000000-0000-4000-8000-0000000000d1',
      mediaType: 'application/pdf',
      caption: 'The excavation report',
    };
    const { article } = await renderEvent({
      ...withPassage,
      event: { ...withPassage.event, attachments: [pdf] },
    });
    const order = [
      'They met at the wells',
      'Within this event',
      'The opening single combats',
      'Revealed in this event',
      'Documents',
      'The excavation report',
      'Previous',
    ].map((text) => article.indexOf(text));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // A sub-event opens in the life's own reading, in v2 too.
    expect(article).toContain(`href="/r/4/v2/lives/${LIFE}/read/${DUELS}`);
    expect(article).toContain(`href="/r/4/assets/${pdf.assetId}"`);
  });

  it('has no sections for events within it or documents when it has none', async () => {
    const { article } = await renderEvent({ ...reading, within: [] });
    expect(article).not.toContain('Within this event');
    expect(article).not.toContain('Documents');
  });

  it('has no turn where there is no neighbour, and no story section without a story', async () => {
    const { article } = await renderEvent({
      ...reading,
      event: { ...reading.event, bodyHtml: null },
    });
    expect(article).not.toContain('They met at the wells');
    expect(article).not.toContain('>The event<');
  });

  it('is not found when the release has no such event', async () => {
    await expect(renderEvent(null)).rejects.toThrow('NOT_FOUND');
  });
});

describe('reader v2’s side column', () => {
  it('lists the sources of their part and of the event, and nothing else of the aside', async () => {
    const { sources } = await renderEvent();
    expect(sources.indexOf('Sources for their part')).toBeLessThan(sources.indexOf('Lecture'));
    expect(sources.indexOf('Lecture')).toBeLessThan(sources.indexOf('Sources for the event'));
    expect(sources.indexOf('Sources for the event')).toBeLessThan(sources.indexOf('al-Sīrah'));
  });

  it('has no list for an event with no sources', async () => {
    const { sources } = await renderEvent({
      ...reading,
      parts: [],
      event: { ...reading.event, sources: [] },
    });
    expect(sources).toBe('');
  });
});

describe('reader v2’s "Read as"', () => {
  const asOf = (offered: ReadingEvent['readAsText'], perspective = reading.perspective) => ({
    ...reading,
    readAsText: offered,
    perspective,
  });
  const fatimah = { ...ABU_BAKR, id: FATIMAH, name: 'Fāṭimah', arabic: null };

  it('is not there when no one but the life being read has a part to read', async () => {
    expect((await renderEvent(asOf([ALI]))).article).not.toContain('Read as');
    expect((await renderEvent(asOf([]))).article).not.toContain('Read as');
  });

  it('offers the life being read and the others with text, as links in v2 that work without script', async () => {
    const { article } = await renderEvent(asOf([ALI, ABU_BAKR, fatimah]));
    expect(article).toContain('Read as');
    expect(article).toContain('<details');
    // The life is the page's own default; the others name themselves in `as`.
    expect(article).toContain(`href="/r/4/v2/lives/${LIFE}/read/${BADR}?order=time"`);
    expect(article).toContain(
      `href="/r/4/v2/lives/${LIFE}/read/${BADR}?order=time&amp;as=${OTHER}"`,
    );
    expect(article).toContain(`as=${FATIMAH}"`);
    // No "Everyone", and no "Someone else…".
    expect(article).not.toContain('Everyone');
    expect(article).not.toContain('Someone else');
  });

  it('marks the part now read and shows it in the pill, in the chips row', async () => {
    const { article } = await renderEvent(asOf([ALI, ABU_BAKR]));
    expect(article).toMatch(/<summary[^>]*>[^]*ʿAlī[^]*▾/);
    expect(article).toMatch(/aria-current="true"[^>]*>[^]*ʿAlī/);
    expect(article.indexOf('Age 52 to 54')).toBeLessThan(article.indexOf('Read as'));
    expect(article.indexOf('Read as')).toBeLessThan(article.indexOf('They met at the wells'));
    // Read as someone offered, that someone is the one marked.
    const asAbuBakr = (await renderEvent(asOf([ALI, ABU_BAKR], ABU_BAKR))).article;
    expect(asAbuBakr).toMatch(/<summary[^>]*>[^]*Abu Bakr[^]*▾/);
  });
});

describe('reader v2’s people in the event', () => {
  it('lists the others in the side column, and opens everyone in a sheet', async () => {
    const { people } = await renderEvent();
    expect(people).toContain('People in this event');
    expect(people).toContain('Abu Bakr');
    expect(people).toContain(`href="/r/4/lives/${OTHER}"`);
    expect(people).toContain('All 9 people');
    expect(people).toContain('<dialog');
  });

  it('is not found when the release has no such event', async () => {
    await expect(renderEvent(null)).rejects.toThrow('NOT_FOUND');
  });
});
