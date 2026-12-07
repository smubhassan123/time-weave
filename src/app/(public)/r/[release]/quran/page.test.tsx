import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { titled } from '@/client/components/page-title';
import { QURAN_SURAHS } from '@/shared/model';
import type { QuranResponse } from '@/shared/model';

import QuranPage, { metadata } from './page';

const mocks = vi.hoisted(() => ({ quran: vi.fn() }));
vi.mock('../open-link', async () => ({
  openLink: (await import('../testing/open-link')).openAsWritten,
}));
vi.mock('@/server/public/read-passages', () => ({ getQuranPage: mocks.quran }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
}));

const quran = (counts: Record<number, number>): QuranResponse => ({
  release: 4,
  surahs: QURAN_SURAHS.map((surah) => ({ ...surah, passageCount: counts[surah.number] ?? 0 })),
});

const render = async (release = '4') =>
  renderToStaticMarkup(
    await QuranPage({ params: Promise.resolve({ release }), searchParams: Promise.resolve({}) }),
  );

describe('the Qur’an page', () => {
  beforeEach(() => {
    mocks.quran.mockReset().mockResolvedValue(quran({ 8: 2, 33: 1 }));
  });

  it('lists all 114 surahs in order, each with its Arabic name', async () => {
    const html = await render();
    expect(html.match(/<li /g)).toHaveLength(114);
    expect(html.indexOf('Al-Fatihah')).toBeLessThan(html.indexOf('Al-Baqarah'));
    expect(html.indexOf('Al-Baqarah')).toBeLessThan(html.indexOf('An-Nas'));
    expect(html).toContain('<bdi lang="ar" dir="rtl"');
  });

  it('links only the surahs that have a verse tied to events, and says how many', async () => {
    const html = await render();
    expect(html).toContain('href="/r/4/quran/8"');
    expect(html).toContain('href="/r/4/quran/33"');
    expect(html.match(/href="\/r\/4\/quran\/\d+"/g)).toHaveLength(2);
    expect(html).toContain('2 verses tied to events');
    expect(html).toContain('1 verse tied to events');
    expect(html).toContain('No verse yet');
  });

  it('links to the hadith collections', async () => {
    expect(await render()).toContain('href="/r/4/hadith"');
  });

  it('is titled', () => {
    expect(metadata).toEqual(titled('The Qur’an'));
  });

  it('is not found for a bad address, and for a release that is not there', async () => {
    await expect(render('0')).rejects.toThrow('NOT_FOUND');
    mocks.quran.mockResolvedValue(null);
    await expect(render()).rejects.toThrow('NOT_FOUND');
  });
});
