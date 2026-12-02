import { describe, expect, it } from 'vitest';

import {
  defaultDisplaySettings,
  displaySettingKeys,
  displaySettingValues,
  parseReaderCookie,
  READER_COOKIE_VERSION,
} from './reader-cookie';

const DEFAULTS = { v: READER_COOKIE_VERSION, settings: defaultDisplaySettings };

describe('display setting defaults', () => {
  it('are allowed values, and match the design (W12, plan 11.3 and 11.4)', () => {
    for (const key of displaySettingKeys) {
      expect(displaySettingValues[key]).toContain(defaultDisplaySettings[key]);
    }
    expect(defaultDisplaySettings).toEqual({
      dates: 'ah-ce',
      ages: 'lunar',
      honorific: 'ligature',
      names: 'transliteration',
      theme: 'system',
    });
  });
});

describe('parseReaderCookie', () => {
  it('keeps a valid cookie as it is', () => {
    const cookie = {
      v: 1,
      settings: { dates: 'ce', ages: 'solar', honorific: 'english', names: 'both', theme: 'dark' },
    };
    expect(parseReaderCookie(cookie)).toEqual(cookie);
  });

  it.each([undefined, null, 'text', 7, [], {}, { v: 2, settings: { dates: 'ce' } }, { v: 0 }])(
    'gives the defaults for %j',
    (value) => {
      expect(parseReaderCookie(value)).toEqual(DEFAULTS);
    },
  );

  it('falls back to the defaults when settings is not an object', () => {
    expect(parseReaderCookie({ v: 1, settings: 'dark' })).toEqual(DEFAULTS);
  });

  it('falls back field by field, keeping the valid fields', () => {
    const parsed = parseReaderCookie({
      v: 1,
      settings: { dates: 'ce', ages: 'weekly', honorific: 3, theme: 'dark' },
    });
    expect(parsed.settings).toEqual({
      dates: 'ce',
      ages: 'lunar',
      honorific: 'ligature',
      names: 'transliteration',
      theme: 'dark',
    });
  });

  it('drops fields it does not know (M35 adds progress later)', () => {
    expect(parseReaderCookie({ ...DEFAULTS, extra: true })).toEqual(DEFAULTS);
  });
});
