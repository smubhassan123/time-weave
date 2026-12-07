import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { HadithView } from '@/shared/model';

import HadithCollectionPage, { generateMetadata } from './page';

const mocks = vi.hoisted(() => ({ hadith: vi.fn() }));
vi.mock('../../open-link', async () => ({
  openLink: (await import('../../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-passages', () => ({ getHadithPage: mocks.hadith }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const HADITH = '00000000-0000-4000-8000-0000000000c1';
const HIJRA = '00000000-0000-4000-8000-0000000000c2';

const view: HadithView = {
  release: 4,
  collection: { key: 'bukhari', nameEn: 'Bukhari', nameAr: 'صحيح البخاري' },
  passages: [
    {
      id: HADITH,
      slug: 'bukhari-1',
      kind: 'hadith',
      reference: { kind: 'hadith', collectionKey: 'bukhari', number: 1 },
      referenceText: 'Bukhari 1',
      arabic: 'إنما الأعمال بالنيات',
      transliteration: null,
      translation: 'Actions are by intentions',
      events: [
        {
          relation: 'said_during',
          note: null,
          event: { id: HIJRA, title: 'The Hijra' },
          dates: null,
        },
      ],
      era: null,
    },
  ],
};

const render = async (params: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await HadithCollectionPage({
      params: Promise.resolve({ release: '4', collection: 'bukhari', ...params }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('a hadith collection page', () => {
  beforeEach(() => {
    mocks.hadith.mockReset().mockResolvedValue(view);
  });

  it('names the collection in English and Arabic and lists its hadith with "Said during"', async () => {
    const html = await render();
    expect(mocks.hadith).toHaveBeenCalledWith(4, 'bukhari');
    expect(html).toContain('Bukhari');
    expect(html).toContain('صحيح البخاري');
    expect(html).toContain(`href="/r/4/passages/${HADITH}"`);
    expect(html).toContain('Said during');
    expect(html).toContain(`href="/r/4/events/${HIJRA}"`);
    expect(html).toContain('Undated');
  });

  it('has a breadcrumb back to the hadith collections, ending at this collection', async () => {
    const html = await render();
    const crumbs = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect(crumbs).toContain('<a href="/r/4/hadith">Hadith</a>');
    expect(crumbs).toContain('aria-current="page"');
    expect(crumbs).toContain('Bukhari');
  });

  it('is not found for a bad address, and for a collection the release has no hadith of', async () => {
    await expect(render({ collection: 'Not A Key' })).rejects.toThrow('NOT_FOUND');
    mocks.hadith.mockResolvedValue(null);
    await expect(render({ collection: 'muslim' })).rejects.toThrow('NOT_FOUND');
  });

  it('is titled with the collection', async () => {
    const params = Promise.resolve({ release: '4', collection: 'bukhari' });
    expect(await generateMetadata({ params })).toEqual(titled('Bukhari'));
    mocks.hadith.mockResolvedValue(null);
    expect(await generateMetadata({ params })).toEqual({});
  });
});
