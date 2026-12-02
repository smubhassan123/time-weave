import { describe, expect, it } from 'vitest';

import {
  defaultDisplaySettings,
  displaySettingKeys,
  displaySettingValues,
  parseReaderCookie,
  PROGRESS_LIMIT,
  READ_MARKS_LIMIT,
  READER_COOKIE_VERSION,
  readMarkOf,
} from './reader-cookie';

const DEFAULTS = {
  v: READER_COOKIE_VERSION,
  settings: defaultDisplaySettings,
  progress: [],
  read: [],
};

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
      progress: [],
      read: [],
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

  it('drops fields it does not know', () => {
    expect(parseReaderCookie({ ...DEFAULTS, extra: true })).toEqual(DEFAULTS);
  });
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const place = (n: number, scope: 'life' | 'path' = 'life') => ({
  scope,
  id: uuid(n),
  target: uuid(1000 + n),
  position: n,
  release: 2,
  title: `Event ${String(n)}`,
});

describe('reading progress in the cookie', () => {
  it('keeps valid places and read marks, most recent first', () => {
    const cookie = {
      ...DEFAULTS,
      progress: [place(2), place(1, 'path')],
      read: ['0000000a', 'ff00ff00'],
    };
    expect(parseReaderCookie(cookie)).toEqual(cookie);
  });

  it('keeps the settings when the places are bad', () => {
    const settings = { ...defaultDisplaySettings, theme: 'dark' };
    for (const progress of ['text', 7, { a: 1 }, null]) {
      expect(parseReaderCookie({ v: 1, settings, progress })).toEqual({
        ...DEFAULTS,
        settings,
      });
    }
  });

  it('drops one bad place and read mark without losing the others', () => {
    const parsed = parseReaderCookie({
      ...DEFAULTS,
      progress: [place(1), { ...place(2), position: 0 }, 'x', place(3, 'path')],
      read: ['0000000a', 'not-hex!', 5, 'ff00ff00'],
    });
    expect(parsed.progress).toEqual([place(1), place(3, 'path')]);
    expect(parsed.read).toEqual(['0000000a', 'ff00ff00']);
  });

  it('keeps one place per scope and id, the most recent, and at most ten', () => {
    const many = Array.from({ length: PROGRESS_LIMIT + 5 }, (_, n) => place(n + 1));
    expect(parseReaderCookie({ ...DEFAULTS, progress: many }).progress).toEqual(
      many.slice(0, PROGRESS_LIMIT),
    );
    const repeated = [place(1), place(2), { ...place(1), position: 9 }];
    expect(parseReaderCookie({ ...DEFAULTS, progress: repeated }).progress).toEqual([
      place(1),
      place(2),
    ]);
    // The same id in a life and in a path are two scopes.
    expect(
      parseReaderCookie({ ...DEFAULTS, progress: [place(1), place(1, 'path')] }).progress,
    ).toHaveLength(2);
  });

  it('keeps at most 200 distinct read marks', () => {
    const marks = Array.from({ length: READ_MARKS_LIMIT + 20 }, (_, n) =>
      n.toString(16).padStart(8, '0'),
    );
    expect(parseReaderCookie({ ...DEFAULTS, read: [...marks, marks[0]] }).read).toEqual(
      marks.slice(0, READ_MARKS_LIMIT),
    );
  });

  it('cuts a long saved title to one short line', () => {
    const title = parseReaderCookie({
      ...DEFAULTS,
      progress: [{ ...place(1), title: `  ${'ع'.repeat(200)}  ` }],
    }).progress[0]?.title;
    expect(Array.from(title ?? '')).toHaveLength(80);
    expect(title?.endsWith('…')).toBe(true);
  });

  it('turns an event id into a short read mark', () => {
    expect(readMarkOf('ABCDEF12-0000-4000-8000-000000000001')).toBe('abcdef12');
  });
});
