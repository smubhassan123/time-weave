import { describe, expect, it } from 'vitest';

import { passageLabel } from './passage-label';

const collections = [{ key: 'bukhari', nameEn: 'Bukhari' }];

describe('passageLabel', () => {
  it('names a verse or a run of verses with the Qur’an', () => {
    expect(
      passageLabel({ kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 }, collections),
    ).toBe('Qur’an 33:9-10');
    expect(passageLabel({ kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 9 }, collections)).toBe(
      'Qur’an 33:9',
    );
  });

  it('names a hadith by its collection and number, as a reference reads', () => {
    expect(
      passageLabel({ kind: 'hadith', collectionKey: 'bukhari', number: 3041 }, collections),
    ).toBe('Bukhari 3041');
  });

  it('reads a collection that is not listed as its key', () => {
    expect(passageLabel({ kind: 'hadith', collectionKey: 'darimi', number: 2 }, collections)).toBe(
      'darimi 2',
    );
  });
});
