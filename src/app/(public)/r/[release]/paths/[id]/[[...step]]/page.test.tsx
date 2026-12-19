import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { LinkRef } from '@/server/public/links';
import type { PathStepRow, ReadingPathContents } from '@/server/public/reading-path';
import type { ReadingEvent } from '@/shared/model';

import ReadPathPage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ path: vi.fn(), event: vi.fn(), link: vi.fn() }));
vi.mock('../../../open-link', () => ({ openLink: mocks.link }));
vi.mock('@/server/public/read-life', () => ({
  getPathContents: mocks.path,
  getEventReading: mocks.event,
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/r/1/paths/a/read',
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  redirect: (href: string) => {
    throw new Error(`REDIRECT ${href}`);
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PATH = uuid(50);
const [ALI, ABU_BAKR] = [uuid(1), uuid(3)] as [string, string];
const [HIJRA, BADR, ALI_LIFE] = [uuid(10), uuid(11), uuid(2)] as [string, string, string];
const [FIRST, SECOND, THIRD, AGAIN] = [uuid(61), uuid(62), uuid(63), uuid(64)] as [
  string,
  string,
  string,
  string,
];

const step = (id: string, title: string, extra: Partial<PathStepRow>): PathStepRow => ({
  id,
  chapterId: null,
  periodId: null,
  title,
  years: { ah: '1 AH', ce: '622 CE' },
  eventId: HIJRA,
  endpoint: null,
  perspective: ALI,
  noteHtml: null,
  noteSources: [],
  ...extra,
});

const contents: ReadingPathContents = {
  release: 4,
  id: PATH,
  title: 'The road to Badr',
  summary: 'From the Hijra to the first battle.',
  steps: [
    step(FIRST, 'The Hijra', { noteHtml: '<p>Why the road starts here.</p>' }),
    step(SECOND, 'Battle of Badr', { eventId: BADR, perspective: ABU_BAKR, years: null }),
    step(THIRD, 'Birth of Ali', { eventId: ALI_LIFE, endpoint: 'start', perspective: null }),
    // The Hijra again: the same event is a second step with its own address.
    step(AGAIN, 'The Hijra', {}),
  ],
};

const reading = (id: string, title: string): ReadingEvent => ({
  release: 4,
  event: {
    id,
    slug: 'x',
    title,
    titleAr: null,
    kind: 'momentary',
    displayClass: 'event',
    summary: null,
    bodyHtml: '<p>The story of it.</p>',
    look: 'default',
    attachments: [],
    place: null,
    timing: {
      start: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      end: { lower: '1', lowerInclusive: true, upper: '2', upperInclusive: false },
      status: 'bounded',
      basis: 'source',
      explanationId: null,
    },
    explanations: [],
    sources: [],
    passages: [],
  },
  perspective: null,
  parts: [],
  dates: { ah: '1 AH', ce: '622 CE' },
  dateWordings: [],
  dateSources: [],
  age: null,
  claims: [{ kind: 'date', dates: { ah: '1 AH', ce: '622 CE' }, basis: 'The sources date it.' }],
  readAs: [],
  readAsText: [],
  within: [],
  comparisons: [],
  participants: { items: [], entities: [], total: 0, nextCursor: null },
  composition: { people: 0, groups: 0, roles: [] },
});

const render = async (
  params: { release?: string; id?: string; step?: string[] },
  search: Record<string, string> = {},
) =>
  renderToStaticMarkup(
    await ReadPathPage({
      params: Promise.resolve({ release: '4', id: PATH, ...params }),
      searchParams: Promise.resolve(search),
    }),
  );

const openAsWritten = async (input: { release: string; refs: readonly LinkRef[] }) =>
  (await import('../../../testing/open-link')).openAsWritten(input);

describe('the reading path page', () => {
  beforeEach(() => {
    mocks.path.mockReset().mockResolvedValue(contents);
    mocks.event
      .mockReset()
      .mockImplementation((_release: number, eventId: string) =>
        Promise.resolve(reading(eventId, eventId === BADR ? 'Battle of Badr' : 'The Hijra')),
      );
    mocks.link.mockReset().mockImplementation(openAsWritten);
  });

  it('opens a step in the perspective of the path, as the page of a life reads its events', async () => {
    const html = await render({ step: ['read', FIRST] });
    expect(mocks.path).toHaveBeenCalledWith(4, PATH);
    expect(mocks.event).toHaveBeenCalledWith(4, HIJRA, ALI, null, null);
    expect(html).toContain('<h1');
    expect(html).toContain('The story of it.');
  });

  it('opens a step in its own perspective when it has one, and as everyone when no one is named', async () => {
    await render({ step: ['read', SECOND] });
    expect(mocks.event).toHaveBeenLastCalledWith(4, BADR, ABU_BAKR, null, null);
    await render({ step: ['read', AGAIN] });
    expect(mocks.event).toHaveBeenLastCalledWith(4, HIJRA, ALI, null, null);
    await render({ step: ['read', THIRD] });
    expect(mocks.event).toHaveBeenLastCalledWith(4, ALI_LIFE, null, null, 'start');
  });

  it('reads a step at one end of a life as that end, and titles it so', async () => {
    const html = await render({ step: ['read', THIRD] });
    expect(html).toMatch(/<h1[^>]*>Birth of Ali<\/h1>/);
  });

  it('numbers the steps of the path, and links each by its item id and its neighbours', async () => {
    const html = await render({ step: ['read', SECOND] });
    expect(html).toContain('The road to Badr · step 2 of 4');
    expect(html).toContain('2 of 4');
    expect(html).toContain(`href="/r/4/paths/${PATH}/read/${FIRST}"`);
    expect(html).toContain(`href="/r/4/paths/${PATH}/read/${THIRD}"`);
    expect(html).toContain('Contents · 2 / 4');
    expect(html).toContain('Tip: the ← and → keys turn the page.');
    expect(html.match(/aria-current="step"/g)).toHaveLength(1);
  });

  it('has the phone’s compact bar and ‹ Contents › at the foot, as a life has, and no life to compare', async () => {
    const html = await render({ step: ['read', SECOND] });
    expect(html).toMatch(/<button[^>]*aria-label="Reading menu"/);
    const bottom = html.slice(html.indexOf('aria-label="Reading controls"'));
    expect(bottom).toContain('Contents · 2 / 4');
    expect(bottom).toContain('aria-label="Previous event"');
    expect(bottom).toContain('aria-label="Next event"');
    expect(html).not.toContain('+ Compare');
  });

  it('lists every step once, the same event twice when the path goes through it twice, and offers no other order', async () => {
    const html = await render({ step: ['read', FIRST] });
    for (const item of [FIRST, SECOND, THIRD, AGAIN]) {
      expect(html).toContain(`href="/r/4/paths/${PATH}/read/${item}"`);
    }
    expect(html).not.toContain('Author’s telling');
    expect(html).not.toContain('Time order');
    expect(html).toContain('aria-label="Steps of this reading path"');
  });

  it('says what the path is about in its contents, and puts the author’s note with the step', async () => {
    const html = await render({ step: ['read', FIRST] });
    expect(html).toContain('From the Hijra to the first battle.');
    expect(html).toContain('The author’s note');
    expect(html.indexOf('Why the road starts here.')).toBeLessThan(
      html.indexOf('The story of it.'),
    );
    expect(await render({ step: ['read', SECOND] })).not.toContain('The author’s note');
  });

  it('shows no date beside a step with none, and never invents one', async () => {
    const html = await render({ step: ['read', FIRST] });
    // The row of a step in the contents, not the ‹ › buttons that lead to it.
    const row = (item: string) =>
      [...html.matchAll(new RegExp(`href="/r/4/paths/${PATH}/read/${item}"[^>]*>.*?</a>`, 'g'))]
        .map((found) => found[0])
        .find((link) => link.includes('rowTitle')) ?? '';
    expect(row(FIRST)).toContain('date-ah');
    expect(row(SECOND)).toContain('Battle of Badr');
    expect(row(SECOND)).not.toContain('date-');
  });

  it('opens the path at its first step for /paths/{id}, keeping the rest of the query', async () => {
    await expect(render({}, { dates: 'ce' })).rejects.toThrow(
      `REDIRECT /r/4/paths/${PATH}/read/${FIRST}?dates=ce`,
    );
    await expect(render({ step: ['read'] })).rejects.toThrow(
      `REDIRECT /r/4/paths/${PATH}/read/${FIRST}`,
    );
  });

  it('opens the path at its start when the step is no longer in it, so an old saved place still resolves', async () => {
    const removed = uuid(99);
    await expect(render({ step: ['read', removed] })).rejects.toThrow(
      `REDIRECT /r/4/paths/${PATH}/read/${FIRST}`,
    );
    expect(mocks.event).not.toHaveBeenCalled();
  });

  it('says the path was retired, instead of a missing page, when the release no longer has it', async () => {
    mocks.link.mockResolvedValue({
      kind: 'archived',
      type: 'reading_path',
      title: 'The road to Tabuk',
    });
    const html = await render({ step: ['read', FIRST] });
    expect(html).toContain('“The road to Tabuk” is no longer in the collection');
    expect(mocks.path).not.toHaveBeenCalled();
  });

  it('starts with the link of the page, like every page of an edition, and shows its notice', async () => {
    await render({ step: ['read', FIRST] }, { dates: 'ce' });
    expect(mocks.link).toHaveBeenCalledWith(
      expect.objectContaining({
        release: '4',
        refs: [{ type: 'reading_path', ref: PATH }],
        query: { dates: 'ce' },
      }),
    );
    const { address } = mocks.link.mock.calls[0]?.[0] as {
      address: (release: number, ids: string[]) => { pathname: string };
    };
    // An old edition's link is the same step in the latest edition.
    expect(address(7, [PATH]).pathname).toBe(`/r/7/paths/${PATH}/read/${FIRST}`);
    mocks.link.mockResolvedValue({
      kind: 'open',
      release: 4,
      ids: [PATH],
      notice: { edition: true, moved: null },
    });
    expect(await render({ step: ['read', FIRST] })).toContain('latest edition');
  });

  it('titles the page with the step and the path, opening at the first step when none is named', async () => {
    const params = (step?: string[]) => Promise.resolve({ release: '4', id: PATH, step });
    expect(await generateMetadata({ params: params(['read', SECOND]) })).toEqual({
      title: titled('Battle of Badr', 'The road to Badr').title,
    });
    expect(await generateMetadata({ params: params() })).toEqual({
      title: titled('The Hijra', 'The road to Badr').title,
    });
    mocks.path.mockResolvedValue(null);
    expect(await generateMetadata({ params: params() })).toEqual({});
  });

  it('says so, instead of failing, for a path with no steps', async () => {
    mocks.path.mockResolvedValue({ ...contents, steps: [] });
    const html = await render({});
    expect(html).toContain('This reading path has no steps to read in this release yet.');
    expect(mocks.event).not.toHaveBeenCalled();
  });

  it('is not found for a path or an event the release lacks, and for a bad address', async () => {
    mocks.path.mockResolvedValue(null);
    await expect(render({ step: ['read', FIRST] })).rejects.toThrow('NOT_FOUND');
    mocks.path.mockResolvedValue(contents);
    mocks.event.mockResolvedValue(null);
    await expect(render({ step: ['read', FIRST] })).rejects.toThrow('NOT_FOUND');
    await expect(render({ release: '0' })).rejects.toThrow('NOT_FOUND');
    await expect(render({ id: 'not-an-id' })).rejects.toThrow('NOT_FOUND');
    for (const step of [
      ['look', FIRST],
      ['read', 'not-an-id'],
      ['read', FIRST, FIRST],
    ]) {
      await expect(render({ step })).rejects.toThrow('NOT_FOUND');
    }
  });
});
