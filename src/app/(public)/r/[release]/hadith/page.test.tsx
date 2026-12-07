import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import type { HadithIndexResponse } from '@/shared/model';

import HadithIndexPage, { metadata } from './page';

const mocks = vi.hoisted(() => ({ index: vi.fn() }));
vi.mock('../open-link', async () => ({
  openLink: (await import('../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-passages', () => ({ getHadithIndexPage: mocks.index }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const index = (collections: HadithIndexResponse['collections']): HadithIndexResponse => ({
  release: 4,
  collections,
});

const bukhari = { key: 'bukhari', nameEn: 'Bukhārī', nameAr: 'صحيح البخاري', passageCount: 3 };
const ahmad = { key: 'ahmad', nameEn: 'Musnad Aḥmad', nameAr: null, passageCount: 1 };

const render = async (release = '4') =>
  renderToStaticMarkup(
    await HadithIndexPage({
      params: Promise.resolve({ release }),
      searchParams: Promise.resolve({}),
    }),
  );

describe('the hadith page', () => {
  beforeEach(() => {
    mocks.index.mockReset().mockResolvedValue(index([bukhari, ahmad]));
  });

  it('lists each collection it is given, with its count, its Arabic name, and a link to it', async () => {
    const html = await render();
    expect(mocks.index).toHaveBeenCalledWith(4);
    expect(html.match(/<li /g)).toHaveLength(2);
    expect(html).toContain('href="/r/4/hadith/bukhari"');
    expect(html).toContain('href="/r/4/hadith/ahmad"');
    expect(html).toContain('3 hadith tied to events');
    expect(html).toContain('1 hadith tied to events');
    expect(html).toContain('صحيح البخاري');
    expect(html.match(/<bdi lang="ar" dir="rtl"/g)).toHaveLength(1);
  });

  it('says so when no hadith is tied to an event, and lists nothing', async () => {
    mocks.index.mockResolvedValue(index([]));
    const html = await render();
    expect(html).toContain('No hadith of any collection is tied to an event in this release yet.');
    expect(html).not.toContain('<li ');
  });

  it('is titled', () => {
    expect(metadata).toEqual(titled('Hadith'));
  });

  it('is not found for a bad address, and for a release that is not there', async () => {
    await expect(render('0')).rejects.toThrow('NOT_FOUND');
    mocks.index.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
  });
});
