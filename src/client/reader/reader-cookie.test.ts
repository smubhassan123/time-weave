import { describe, expect, it } from 'vitest';

import {
  PROGRESS_LIMIT,
  READ_MARKS_LIMIT,
  READER_COOKIE_NAME,
  defaultDisplaySettings,
  displaySettingKeys,
  displaySettingValues,
} from '@/shared/model';
import type { DisplaySettings, ReaderCookie, ReaderProgress } from '@/shared/model';

import {
  COOKIE_BUDGET,
  decodeReaderCookie,
  encodeReaderCookie,
  isRead,
  markRead,
  readMarks,
  readReaderCookie,
  saveDisplaySettings,
  saveProgress,
  writeReaderCookie,
} from './reader-cookie';

const DEFAULTS: ReaderCookie = { v: 1, settings: defaultDisplaySettings, progress: [], read: [] };
const CHOSEN: ReaderCookie = {
  v: 1,
  progress: [],
  read: [],
  settings: {
    dates: 'ce-ah',
    ages: 'solar',
    honorific: 'abbreviation',
    names: 'arabic',
    theme: 'dark',
  },
};

/** Stands in for document.cookie: keeps the "name=value" part of what was set. */
function cookieJar() {
  let stored = '';
  return {
    set: (cookieString: string) => {
      stored = cookieString.split(';')[0] ?? '';
    },
    get: () => stored,
  };
}

describe('reader cookie codec', () => {
  it('round-trips every value of every setting', () => {
    for (const key of displaySettingKeys) {
      for (const value of displaySettingValues[key]) {
        const settings: DisplaySettings = { ...defaultDisplaySettings, [key]: value };
        const cookie: ReaderCookie = { v: 1, settings, progress: [], read: [] };
        expect(decodeReaderCookie(encodeReaderCookie(cookie))).toEqual(cookie);
      }
    }
  });

  it('is URL-encoded JSON, safe to put in a cookie', () => {
    const encoded = encodeReaderCookie(CHOSEN);
    expect(encoded).not.toMatch(/[;,\s"]/);
    expect(JSON.parse(decodeURIComponent(encoded))).toEqual(CHOSEN);
  });

  it.each([undefined, '', 'not json', '%E0%A4%A', encodeURIComponent('{"v":'), '%7B%7D'])(
    'gives the defaults for a missing or corrupt cookie (%j)',
    (value) => {
      expect(decodeReaderCookie(value)).toEqual(DEFAULTS);
    },
  );

  it('gives the defaults for another version', () => {
    const old = encodeURIComponent(JSON.stringify({ ...CHOSEN, v: 0 }));
    const future = encodeURIComponent(JSON.stringify({ ...CHOSEN, v: 2 }));
    expect(decodeReaderCookie(old)).toEqual(DEFAULTS);
    expect(decodeReaderCookie(future)).toEqual(DEFAULTS);
  });

  it('keeps the valid settings when one value is invalid', () => {
    const value = encodeURIComponent(
      JSON.stringify({ v: 1, settings: { ...CHOSEN.settings, dates: 'julian' } }),
    );
    expect(decodeReaderCookie(value).settings).toEqual({ ...CHOSEN.settings, dates: 'ah-ce' });
  });
});

describe('reading and writing the cookie', () => {
  it('writes with the documented attributes', () => {
    let written = '';
    writeReaderCookie(CHOSEN, (value) => (written = value), false);
    expect(written.split('; ').slice(1)).toEqual(['Path=/', 'Max-Age=31536000', 'SameSite=Lax']);
    expect(written.startsWith('tw_reader=')).toBe(true);
    expect(written).not.toContain('HttpOnly');
  });

  it('adds Secure on https only', () => {
    let written = '';
    writeReaderCookie(CHOSEN, (value) => (written = value), true);
    expect(written.split('; ')).toContain('Secure');
  });

  it('reads back what was written', () => {
    const jar = cookieJar();
    writeReaderCookie(CHOSEN, jar.set, true);
    expect(readReaderCookie(jar.get())).toEqual(CHOSEN);
  });

  it('finds the cookie among others, and defaults when it is absent', () => {
    const value = encodeReaderCookie(CHOSEN);
    expect(readReaderCookie(`a=1; tw_reader=${value}; b=2`)).toEqual(CHOSEN);
    expect(readReaderCookie('a=1; xtw_reader=nope')).toEqual(DEFAULTS);
    expect(readReaderCookie('')).toEqual(DEFAULTS);
  });

  it('saves settings and reads them back on the next visit', () => {
    const jar = cookieJar();
    saveDisplaySettings(CHOSEN.settings, jar.get(), jar.set, false);
    expect(readReaderCookie(jar.get()).settings).toEqual(CHOSEN.settings);

    saveDisplaySettings({ ...CHOSEN.settings, theme: 'light' }, jar.get(), jar.set, false);
    expect(readReaderCookie(jar.get()).settings).toEqual({ ...CHOSEN.settings, theme: 'light' });
  });
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** Events differ in their first 8 hex digits, which is all a read mark keeps. */
const eventId = (n: number) => `${n.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000`;
const stop = (n: number, extra: Partial<ReaderProgress> = {}): ReaderProgress => ({
  scope: 'life',
  id: uuid(n),
  target: uuid(1000 + n),
  position: n,
  release: 1,
  title: `Event ${String(n)}`,
  ...extra,
});

describe('reader cookie round trip with progress', () => {
  it('round-trips places and read marks next to the settings', () => {
    const cookie = {
      ...CHOSEN,
      progress: [stop(2), stop(1, { scope: 'path' })],
      read: ['0000000a', 'ff00ff00'],
    };
    expect(decodeReaderCookie(encodeReaderCookie(cookie))).toEqual(cookie);
  });

  it('resets progress alone when it is bad, and the settings with it when the version is old', () => {
    const badProgress = encodeURIComponent(
      JSON.stringify({ ...CHOSEN, progress: 'oops', read: { a: 1 } }),
    );
    expect(decodeReaderCookie(badProgress)).toEqual(CHOSEN);
    const old = encodeURIComponent(JSON.stringify({ ...CHOSEN, v: 0, progress: [stop(1)] }));
    expect(decodeReaderCookie(old)).toEqual(DEFAULTS);
  });
});

describe('the size limit', () => {
  const longTitle = 'ع'.repeat(200);
  const crowded = {
    ...DEFAULTS,
    settings: CHOSEN.settings,
    progress: Array.from({ length: PROGRESS_LIMIT }, (_, n) => stop(n + 1, { title: longTitle })),
    read: Array.from({ length: READ_MARKS_LIMIT }, (_, n) => n.toString(16).padStart(8, '0')),
  };

  const size = (value: string) => READER_COOKIE_NAME.length + 1 + value.length;

  it('keeps the whole cookie when it fits', () => {
    const cookie = { ...crowded, progress: [stop(1)], read: crowded.read.slice(0, 50) };
    expect(decodeReaderCookie(encodeReaderCookie(cookie))).toEqual(cookie);
  });

  it('drops the oldest read marks first, then the oldest places, to fit under 4096 bytes', () => {
    // Ten places with non-ASCII titles are about 6 bytes a letter once encoded.
    const full = crowded;
    expect(size(encodeURIComponent(JSON.stringify(full)))).toBeGreaterThan(4096);

    const encoded = encodeReaderCookie(full);
    expect(size(encoded)).toBeLessThanOrEqual(COOKIE_BUDGET);
    expect(COOKIE_BUDGET).toBeLessThan(4096);

    const kept = decodeReaderCookie(encoded);
    expect(kept.settings).toEqual(CHOSEN.settings);
    expect(kept.read).toEqual([]);
    expect(kept.progress.length).toBeGreaterThan(0);
    expect(kept.progress.length).toBeLessThan(PROGRESS_LIMIT);
    // The most recent places stay.
    expect(kept.progress.map((place) => place.id)).toEqual(
      full.progress.slice(0, kept.progress.length).map((place) => place.id),
    );
  });

  it('keeps as many read marks as fit when the places are small', () => {
    const cookie = { ...DEFAULTS, progress: [stop(1)], read: crowded.read };
    const kept = decodeReaderCookie(encodeReaderCookie(cookie));
    expect(kept.read).toEqual(crowded.read.slice(0, kept.read.length));
    expect(kept.progress).toEqual([stop(1)]);
  });

  it('never writes more than the budget, whatever is saved', () => {
    const jar = cookieJar();
    for (let n = 1; n <= 30; n += 1) {
      saveProgress(stop(n, { title: longTitle }), jar.get(), jar.set, true);
      markRead(eventId(5000 + n), jar.get(), jar.set, true);
      expect(jar.get().length).toBeLessThanOrEqual(COOKIE_BUDGET);
    }
  });
});

describe('saving progress and read marks', () => {
  it('upserts one place per scope and moves it to the front', () => {
    const jar = cookieJar();
    saveProgress(stop(1), jar.get(), jar.set, false);
    saveProgress(stop(2), jar.get(), jar.set, false);
    saveProgress(stop(1, { position: 5, title: 'Later' }), jar.get(), jar.set, false);
    expect(readReaderCookie(jar.get()).progress).toEqual([
      stop(1, { position: 5, title: 'Later' }),
      stop(2),
    ]);
  });

  it('keeps the settings and read marks when progress is saved', () => {
    const jar = cookieJar();
    saveDisplaySettings(CHOSEN.settings, jar.get(), jar.set, false);
    markRead(eventId(7), jar.get(), jar.set, false);
    saveProgress(stop(1), jar.get(), jar.set, false);
    const saved = readReaderCookie(jar.get());
    expect(saved.settings).toEqual(CHOSEN.settings);
    expect(saved.read).toHaveLength(1);
    saveDisplaySettings({ ...CHOSEN.settings, theme: 'light' }, jar.get(), jar.set, false);
    expect(readReaderCookie(jar.get()).progress).toEqual([stop(1)]);
  });

  it('cuts a long title and keeps ten places', () => {
    const jar = cookieJar();
    saveProgress(stop(1, { title: 'x'.repeat(300) }), jar.get(), jar.set, false);
    expect(Array.from(readReaderCookie(jar.get()).progress[0]?.title ?? '')).toHaveLength(80);
    for (let n = 2; n <= 14; n += 1) {
      saveProgress(stop(n), jar.get(), jar.set, false);
    }
    const places = readReaderCookie(jar.get()).progress;
    expect(places).toHaveLength(PROGRESS_LIMIT);
    expect(places[0]).toEqual(stop(14));
  });

  it('marks events read, most recent first, and answers isRead', () => {
    const jar = cookieJar();
    expect(isRead(eventId(1), jar.get())).toBe(false);
    markRead(eventId(1), jar.get(), jar.set, false);
    markRead(eventId(2), jar.get(), jar.set, false);
    markRead(eventId(1), jar.get(), jar.set, false);
    expect(readReaderCookie(jar.get()).read).toHaveLength(2);
    expect(isRead(eventId(1), jar.get())).toBe(true);
    expect(isRead(eventId(2), jar.get())).toBe(true);
    expect(isRead(eventId(3), jar.get())).toBe(false);
    expect(readMarks(jar.get()).size).toBe(2);
  });
});
