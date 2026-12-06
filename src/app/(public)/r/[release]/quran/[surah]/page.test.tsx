import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { PassageView, SurahView } from '@/shared/model';

import SurahPage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ surah: vi.fn() }));
vi.mock('../../open-link', async () => ({
  openLink: (await import('../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-passages', () => ({ getSurahPage: mocks.surah }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const [TRENCH, SIEGE, ERA, VERSE_A, VERSE_B, VERSE_C] = [1, 2, 3, 4, 5, 6].map(
  (n) => `00000000-0000-4000-8000-00000000000${String(n)}`,
) as [string, string, string, string, string, string];

const passage = (id: string, ayahs: [number, number], extra: Partial<PassageView> = {}) =>
  ({
    id,
    slug: `quran-33-${String(ayahs[0])}`,
    kind: 'quran',
    reference: { kind: 'quran', surah: 33, firstAyah: ayahs[0], lastAyah: ayahs[1] },
    referenceText:
      ayahs[0] === ayahs[1]
        ? `33:${String(ayahs[0])}`
        : `33:${String(ayahs[0])}-${String(ayahs[1])}`,
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
    transliteration: null,
    translation: `Meaning ${id.slice(-1)}`,
    events: [],
    era: null,
    ...extra,
  }) satisfies PassageView;

const view: SurahView = {
  release: 4,
  surah: {
    number: 33,
    nameAr: 'الأحزاب',
    nameEn: 'Al-Ahzab',
    ayahCount: 73,
    revelation: 'medinan',
    passageCount: 3,
  },
  passages: [
    passage(VERSE_A, [9, 10], {
      events: [
        {
          relation: 'revealed_during',
          note: null,
          event: { id: TRENCH, title: 'Battle of the Trench' },
          dates: { ah: '5 AH', ce: '627 CE' },
        },
      ],
    }),
    passage(VERSE_B, [21, 21], {
      events: [
        {
          relation: 'revealed_during',
          note: null,
          event: { id: SIEGE, title: 'The siege of Banu Qurayza' },
          dates: null,
        },
      ],
    }),
    passage(VERSE_C, [40, 40], {
      era: {
        key: 'medinan-phase',
        name: 'Medinan phase',
        event: { id: ERA, title: 'Medinan years' },
      },
    }),
  ],
};

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await SurahPage({
      params: Promise.resolve({ release: '4', surah: '33', ...params }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('a surah page', () => {
  beforeEach(() => {
    mocks.surah.mockReset().mockResolvedValue(view);
  });

  it('names the surah in English and in Arabic, and where it was revealed', async () => {
    const html = await render();
    expect(mocks.surah).toHaveBeenCalledWith(4, 33);
    expect(html).toContain('Al-Ahzab');
    expect(html).toContain('<bdi lang="ar" dir="rtl" class="');
    expect(html).toContain('Surah 33 · Medinan · 73 ayahs');
    expect(html).toContain('href="/r/4/quran"');
  });

  it('lists the passages in the order it is given them, which the read service sorts by ayah', async () => {
    const html = await render();
    expect(html.indexOf('33:9-10')).toBeLessThan(html.indexOf('33:21'));
    expect(html.indexOf('33:21')).toBeLessThan(html.indexOf('33:40'));
  });

  it('gives each passage its Arabic isolated, its meaning, and a link to its page', async () => {
    const html = await render();
    expect(html).toContain(`href="/r/4/passages/${VERSE_A}"`);
    expect(html).toContain('<p class="');
    expect(html).toMatch(/<p class="[^"]*" dir="rtl"><bdi lang="ar" dir="rtl"/);
    expect(html).toContain('Meaning 4');
  });

  it('says "Revealed during" an event, with its dates, linked to the event', async () => {
    const html = await render();
    expect(html).toContain('Revealed during');
    expect(html).toContain(`href="/r/4/events/${TRENCH}"`);
    expect(html).toContain('Battle of the Trench');
    expect(html).toContain('5 AH');
    expect(html).toContain('627 CE');
  });

  it('says an event with no date is undated, and shows no date for it', async () => {
    const html = await render();
    const siege = html.slice(html.indexOf('The siege of Banu Qurayza')).split('</li>')[0] ?? '';
    expect(siege).toContain('Undated');
    expect(siege).not.toContain('class="date"');
    // The undated event is not given the dates of the other one.
    expect(siege).not.toContain('627 CE');
  });

  it('says a verse placed only in a phase was revealed in that phase, linked to its era event', async () => {
    const html = await render();
    expect(html).toContain(`<a href="/r/4/events/${ERA}">Revealed in the Medinan phase</a>`);
  });

  it('says a verse that is not placed is not placed', async () => {
    mocks.surah.mockResolvedValue({
      ...view,
      passages: [passage(VERSE_A, [9, 10])],
    });
    expect(await render()).toContain('Not yet placed in time');
  });

  it('says so when no verse of the surah is tied to an event', async () => {
    mocks.surah.mockResolvedValue({ ...view, passages: [] });
    expect(await render()).toContain('No verse of this surah is tied to an event');
  });

  it('is not found for a bad address, and for a surah the read service has not got', async () => {
    await expect(render({ surah: 'x' })).rejects.toThrow('NOT_FOUND');
    await expect(render({ release: '0' })).rejects.toThrow('NOT_FOUND');
    mocks.surah.mockResolvedValue(null);
    await expect(render({ surah: '115' })).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with the surah', async () => {
    const params = Promise.resolve({ release: '4', surah: '33' });
    expect(await generateMetadata({ params })).toEqual(titled('Al-Ahzab'));
    mocks.surah.mockResolvedValue(null);
    expect(await generateMetadata({ params })).toEqual({});
  });
});
