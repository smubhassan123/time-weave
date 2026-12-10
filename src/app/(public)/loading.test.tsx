import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import Lives from './lives/loading';
import Home from './loading';
import Compare from './r/[release]/compare/loading';
import EventLoading from './r/[release]/events/[id]/loading';
import People from './r/[release]/events/[id]/people/loading';
import HadithCollection from './r/[release]/hadith/[collection]/loading';
import Hadith from './r/[release]/hadith/loading';
import Life from './r/[release]/lives/[id]/loading';
import Read from './r/[release]/lives/[id]/read/loading';
import Undated from './r/[release]/lives/[id]/undated/loading';
import Passage from './r/[release]/passages/[id]/loading';
import Path from './r/[release]/paths/[id]/loading';
import Surah from './r/[release]/quran/[surah]/loading';
import Quran from './r/[release]/quran/loading';
import Search from './r/[release]/search/loading';
import Weave from './r/[release]/weave/loading';
import Weaves from './weaves/loading';
import WeavesV2 from './weaves/v2/loading';

const here = import.meta.dirname;

/** Every route that waits for its data, by the folder of its `loading.tsx`. */
const loadings: Record<string, () => ReactElement> = {
  '.': Home,
  lives: Lives,
  weaves: Weaves,
  'weaves/v2': WeavesV2,
  'r/[release]/compare': Compare,
  'r/[release]/events/[id]': EventLoading,
  'r/[release]/events/[id]/people': People,
  'r/[release]/hadith': Hadith,
  'r/[release]/hadith/[collection]': HadithCollection,
  'r/[release]/lives/[id]': Life,
  'r/[release]/lives/[id]/read': Read,
  'r/[release]/lives/[id]/undated': Undated,
  'r/[release]/passages/[id]': Passage,
  'r/[release]/paths/[id]': Path,
  'r/[release]/quran': Quran,
  'r/[release]/quran/[surah]': Surah,
  'r/[release]/search': Search,
  'r/[release]/weave': Weave,
};

/** The pages that wait for nothing: they are written out when the site is built. */
const STATIC_PAGES = new Set(['how-dates-work', 'privacy', 'sources-and-method']);

/**
 * The pages that stream their own loading state, so they have no `loading.tsx`: one at or above
 * a page whose catch-all changes on every page turn would show its fallback in place of the
 * whole page each time. Reader v2 (M77) draws its frame (the breadcrumb and the side column)
 * from data kept per release, and waits for the event itself inside a `Suspense` boundary of its
 * own, so only the article shows a spinner.
 */
const STREAMING_PAGES = new Set(['r/[release]/v2/lives/[id]/read/[[...event]]']);

const status = (html: string) => [...html.matchAll(/role="status"/g)];

describe('the loading states of the public pages', () => {
  it.each(Object.keys(loadings))('%s shows one status for a screen reader', (folder) => {
    const Loading = loadings[folder];
    expect(Loading).toBeDefined();
    const html = renderToStaticMarkup(Loading === undefined ? <></> : <Loading />);
    expect(status(html)).toHaveLength(1);
    expect(html).toContain('Loading…');
  });

  it('gives the pages with a heading of their own that heading, so it does not jump in', () => {
    expect(renderToStaticMarkup(<Home />)).toContain('<h1');
    expect(renderToStaticMarkup(<Lives />)).toContain('All lives');
    expect(renderToStaticMarkup(<Weaves />)).toContain('<h1');
    expect(renderToStaticMarkup(<Quran />)).toContain('<h1');
    expect(renderToStaticMarkup(<Hadith />)).toContain('<h1');
  });

  it('is there for every page that reads data', () => {
    const folderOf = (parent: string) => relative(here, parent) || '.';
    const pages = readdirSync(here, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name === 'page.tsx')
      .map((entry) => folderOf(entry.parentPath))
      .filter((folder) => !STATIC_PAGES.has(folder) && !STREAMING_PAGES.has(folder));
    // A page that is an optional catch-all (the steps of a path, the events of a life) is waited
    // for by the folder above it, so that turning from one step to the next keeps the page in view.
    const wanted = pages.map((folder) =>
      folder.endsWith('/[[...event]]') || folder.endsWith('/[[...step]]')
        ? dirname(folder)
        : folder,
    );
    expect(wanted.filter((folder) => !(folder in loadings))).toEqual([]);

    const onDisk = readdirSync(here, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name === 'loading.tsx')
      .map((entry) => folderOf(entry.parentPath));
    expect(onDisk.sort()).toEqual(Object.keys(loadings).sort());
  });
});

describe('the pages that stream their own loading state', () => {
  it.each([...STREAMING_PAGES])(
    '%s has no loading.tsx, and waits in a Suspense boundary',
    (folder) => {
      const page = readFileSync(join(here, folder, 'page.tsx'), 'utf8');
      expect(page).toContain('<Suspense');
      expect(page).toContain('<LoadingArea');
      // Nothing above it, up to the release, would replace the page with a fallback on a turn.
      let at = folder;
      while (at !== 'r/[release]') {
        expect(existsSync(join(here, at, 'loading.tsx'))).toBe(false);
        at = dirname(at);
      }
    },
  );
});
