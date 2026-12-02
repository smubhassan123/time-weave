import { describe, expect, it } from 'vitest';

import { defaultDisplaySettings, displaySettingKeys, displaySettingValues } from '@/shared/model';
import type { DisplaySettings } from '@/shared/model';

import {
  decodeReaderCookie,
  encodeReaderCookie,
  readReaderCookie,
  saveDisplaySettings,
  writeReaderCookie,
} from './reader-cookie';

const DEFAULTS = { v: 1, settings: defaultDisplaySettings };
const CHOSEN = {
  v: 1,
  settings: {
    dates: 'ce-ah',
    ages: 'solar',
    honorific: 'abbreviation',
    names: 'arabic',
    theme: 'dark',
  },
} as const;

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
        const cookie = { v: 1, settings } as const;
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
    const old = encodeURIComponent(JSON.stringify({ v: 0, settings: CHOSEN.settings }));
    const future = encodeURIComponent(JSON.stringify({ v: 2, settings: CHOSEN.settings }));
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
