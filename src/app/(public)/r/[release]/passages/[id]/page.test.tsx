import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { PassagePageView } from '@/shared/model';

import PassagePageRoute, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ passage: vi.fn() }));
vi.mock('../../open-link', async () => ({
  openLink: (await import('../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-passages', () => ({ getPassagePage: mocks.passage }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  useRouter: () => ({ push: vi.fn() }),
}));

const VERSE = '00000000-0000-4000-8000-0000000000d1';
const HADITH = '00000000-0000-4000-8000-0000000000d2';
const [TRENCH, QURAYZA, LATER, SOURCE] = [1, 2, 3, 4].map(
  (n) => `00000000-0000-4000-8000-00000000000${String(n)}`,
) as [string, string, string, string];

const link = (
  eventId: string,
  title: string,
  dates: { ah: string; ce: string } | null,
  note: string | null = null,
) => ({
  relation: 'revealed_during' as const,
  note,
  event: { id: eventId, title },
  dates,
});

const verse: PassagePageView = {
  release: 4,
  collection: null,
  passage: {
    id: VERSE,
    slug: 'quran-33-9-10',
    kind: 'quran',
    reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
    referenceText: '33:9-10',
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا',
    transliteration: 'Yā ayyuhā alladhīna āmanū',
    translation: 'You who believe, remember',
    // In time order: the dated events first, the undated one last.
    events: [
      link(TRENCH, 'Battle of the Trench', { ah: '5 AH', ce: '627 CE' }, 'The ditch'),
      link(LATER, 'The treaty', { ah: '6 AH', ce: '628 CE' }),
      link(QURAYZA, 'The siege of Banu Qurayza', null),
    ],
    era: null,
    source: {
      id: SOURCE,
      kind: 'book',
      title: 'Tafsir al-Tabari',
      author: null,
      locator: null,
      citationLocator: null,
      pdfHref: null,
      url: null,
      note: null,
    },
    noteHtml: '<p>Revealed as the army gathered.</p>',
    noteSources: [],
  },
};

const hadith: PassagePageView = {
  release: 4,
  collection: { key: 'bukhari', nameEn: 'Bukhari', nameAr: 'صحيح البخاري' },
  passage: {
    ...verse.passage,
    id: HADITH,
    kind: 'hadith',
    reference: { kind: 'hadith', collectionKey: 'bukhari', number: 1 },
    referenceText: 'Bukhari 1',
    transliteration: null,
    source: null,
    noteHtml: null,
    events: [],
    era: { key: 'meccan-phase', name: 'Meccan phase', event: null },
  },
};

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await PassagePageRoute({
      params: Promise.resolve({ release: '4', id: VERSE, ...params }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('one passage', () => {
  beforeEach(() => {
    mocks.passage.mockReset().mockResolvedValue(verse);
  });

  it('shows its Arabic isolated and right to left, its transliteration, meaning, source and note', async () => {
    const html = await render();
    expect(mocks.passage).toHaveBeenCalledWith(4, VERSE);
    expect(html).toMatch(/<p class="[^"]*" dir="rtl"><bdi lang="ar" dir="rtl"[^>]*>يَا أَيُّهَا/);
    expect(html).toContain('Yā ayyuhā alladhīna āmanū');
    expect(html).toContain('Meaning');
    expect(html).toContain('You who believe, remember');
    expect(html).toContain('Tafsir al-Tabari');
    expect(html).toContain('Revealed as the army gathered.');
  });

  it('lists its events in the order it is given them, each linked, with its dates and the note on the link', async () => {
    const html = await render();
    const order = ['Battle of the Trench', 'The treaty', 'The siege of Banu Qurayza'].map((title) =>
      html.indexOf(title),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(html).toContain(`href="/r/4/events/${TRENCH}"`);
    expect(html).toContain('5 AH');
    expect(html).toContain('628 CE');
    expect(html).toContain('The ditch');
  });

  it('shows an undated event as undated, with no date, and not the date of the event before it', async () => {
    const html = await render();
    const undated = html.slice(html.indexOf('The siege of Banu Qurayza')).split('</li>')[0] ?? '';
    expect(undated).toContain('Undated');
    expect(undated).not.toContain('class="date"');
    expect(undated).not.toMatch(/\d+ (AH|CE)/);
  });

  it('leads back to its surah and to the Qur’an', async () => {
    const html = await render();
    expect(html).toContain('href="/r/4/quran/33"');
    expect(html).toContain('href="/r/4/quran"');
    expect(html).toContain('al-Aḥzāb');
  });

  it('leads a hadith back to its collection and to the hadith, and names the phase it is placed in', async () => {
    mocks.passage.mockResolvedValue(hadith);
    const html = await render({ id: HADITH });
    expect(html).toContain('href="/r/4/hadith/bukhari"');
    expect(html).toContain('href="/r/4/hadith"');
    expect(html).toContain('Said in the Meccan phase');
    expect(html).not.toContain('Transliteration');
    expect(html).not.toContain('Sources');
  });

  it('is not found for a bad address, and for a passage the release has not got', async () => {
    await expect(render({ id: 'not-an-id' })).rejects.toThrow('NOT_FOUND');
    mocks.passage.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with its reference', async () => {
    const params = Promise.resolve({ release: '4', id: VERSE });
    expect(await generateMetadata({ params })).toEqual(titled('33:9-10'));
    mocks.passage.mockResolvedValue(null);
    expect(await generateMetadata({ params })).toEqual({});
  });
});
