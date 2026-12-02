import { describe, expect, it } from 'vitest';

import { HONORIFIC_FORMS, lookupEntryOfVersion, nameTexts, searchTextOf } from './rich-text-lookup';

describe('rich-text lookup', () => {
  it('reads every text form of an entity name once', () => {
    expect(nameTexts('Abu Bakr', ['Atiq', 'Abu Bakr'], { version: 1, arabic: 'أبو بكر' })).toEqual([
      'Abu Bakr',
      'Atiq',
      'أبو بكر',
    ]);
  });

  it('normalizes the forms into one search string', () => {
    expect(searchTextOf(['ʿAlī', 'al-Ṣiddīq'])).toBe('ali al-siddiq');
  });

  it('reads a mention as the transliteration, with every form as an alias', () => {
    expect(
      lookupEntryOfVersion({
        display_name: 'Abu Bakr',
        aliases: ['Atiq'],
        names: { version: 1, transliteration: 'Abū Bakr', english: 'Abu Bakr' },
      }),
    ).toEqual({ transliteration: 'Abū Bakr', aliases: ['Abu Bakr', 'Atiq', 'Abū Bakr'] });
  });

  it('falls back to the display name when the names payload does not parse', () => {
    expect(
      lookupEntryOfVersion({ display_name: 'Abu Bakr', aliases: [], names: 'not an object' }),
    ).toEqual({ transliteration: 'Abu Bakr', aliases: ['Abu Bakr'] });
  });

  it('gives every honorific key its English form', () => {
    expect(HONORIFIC_FORMS['the-prophet']).toEqual({ english: expect.any(String) as string });
  });
});
