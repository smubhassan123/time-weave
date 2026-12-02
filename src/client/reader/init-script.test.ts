import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { displaySettingKeys, displaySettingValues } from '@/shared/model';
import type { ReaderCookie } from '@/shared/model';

import { readerInitScript } from './init-script';
import { encodeReaderCookie } from './reader-cookie';

function run(cookie: string): Record<string, string> {
  const attributes: Record<string, string> = {};
  const document = {
    cookie,
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    },
  };
  runInNewContext(readerInitScript(), { document });
  return attributes;
}

describe('readerInitScript', () => {
  it('lists every allowed value of every setting from the schema', () => {
    const script = readerInitScript();
    for (const key of displaySettingKeys) {
      expect(script).toContain(`"${key}"`);
      for (const value of displaySettingValues[key]) {
        expect(script).toContain(`"${value}"`);
      }
    }
  });

  it('contains nothing that could close the script tag', () => {
    expect(readerInitScript()).not.toMatch(/<\/?script/i);
  });

  it('applies the saved settings', () => {
    const settings = {
      dates: 'ce',
      ages: 'solar',
      honorific: 'english',
      names: 'both',
      theme: 'dark',
    } as const;
    const cookie: ReaderCookie = { v: 1, settings, progress: [], read: [] };
    expect(run(`a=1; tw_reader=${encodeReaderCookie(cookie)}`)).toEqual({
      'data-dates': 'ce',
      'data-ages': 'solar',
      'data-honorific': 'english',
      'data-names': 'both',
      'data-theme': 'dark',
    });
  });

  it('ignores the reading progress and read marks that share the cookie', () => {
    const value = encodeURIComponent(
      JSON.stringify({
        v: 1,
        settings: { theme: 'dark' },
        progress: [{ scope: 'life', id: 'x', target: 'y', position: 1, release: 1, title: 't' }],
        read: ['0000000a'],
      }),
    );
    expect(run(`tw_reader=${value}`)).toEqual({ 'data-theme': 'dark' });
  });

  it('ignores values that are not allowed, keeping the rest', () => {
    const value = encodeURIComponent(
      JSON.stringify({ v: 1, settings: { dates: 'julian', theme: 'light' } }),
    );
    expect(run(`tw_reader=${value}`)).toEqual({ 'data-theme': 'light' });
  });

  it.each([
    '',
    'a=1',
    'tw_reader=%zz',
    'tw_reader=nope',
    `tw_reader=${encodeURIComponent('{"v":2}')}`,
  ])('changes nothing and does not throw for the cookie %j', (cookie) => {
    expect(run(cookie)).toEqual({});
  });
});
