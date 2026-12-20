import { describe, expect, it } from 'vitest';

import {
  isFullScreenRoute,
  isMoreRoute,
  isPreviewRoute,
  isReaderV2Route,
  isReadingPathRoute,
  isReadingRoute,
} from './public-routes';

describe('isFullScreenRoute', () => {
  it('is true for the weave of a release, with or without a trailing slash or a query', () => {
    expect(isFullScreenRoute('/r/7/weave')).toBe(true);
    expect(isFullScreenRoute('/r/12/weave/')).toBe(true);
    expect(isFullScreenRoute('/r/7/weave?entities=a,b&view=list')).toBe(true);
  });

  it('is false for every other page, including the pages beside the weave', () => {
    for (const pathname of [
      '/',
      '/weaves',
      '/lives',
      '/r/7/compare',
      '/r/7/weaves',
      '/r/7/lives/abc/read',
      '/r/7/weave/more',
      '/r/weave',
      '/author/r/7/weave',
      '/weave',
      // Weave v2 keeps the site header on every state, the canvas too (M85).
      '/weaves/v2',
      '/weaves/v2/',
      '/weaves/v2?entities=a,b',
      '/weaves/v2?period=a&view=list',
      '/r/7/weaves/v2',
    ]) {
      expect(isFullScreenRoute(pathname)).toBe(false);
    }
    expect(isFullScreenRoute(null)).toBe(false);
  });
});

describe('isReadingRoute', () => {
  it('is true for a life being read, at its start or at an event, with or without a query', () => {
    expect(isReadingRoute('/r/7/lives/abc/read')).toBe(true);
    expect(isReadingRoute('/r/7/lives/abc/read/')).toBe(true);
    expect(isReadingRoute('/r/7/lives/abc/read/def')).toBe(true);
    expect(isReadingRoute('/r/7/lives/abc/read/def?order=time&as=everyone')).toBe(true);
  });

  it('is false for every other page, including the life’s own page and the weave', () => {
    for (const pathname of [
      '/',
      '/lives',
      '/r/7/lives/abc',
      '/r/7/lives/abc/undated',
      '/r/7/lives/abc/read/def/more',
      '/r/7/paths/abc',
      '/r/7/events/abc',
      '/r/7/weave',
      '/lives/abc/read',
      '/author/r/7/lives/abc/read',
    ]) {
      expect(isReadingRoute(pathname)).toBe(false);
    }
    expect(isReadingRoute(null)).toBe(false);
  });
});

describe('isReadingRoute for reader v2', () => {
  it('is false for a v2 reading page, so it keeps the site header, in a release and in the preview', () => {
    for (const pathname of [
      '/r/7/v2/lives/abc/read',
      '/r/7/v2/lives/abc/read/def',
      '/r/7/v2/lives/abc/read/def?order=time&as=everyone',
      '/author/preview/v2/lives/abc/read/def',
    ]) {
      expect(isReadingRoute(pathname)).toBe(false);
      expect(isReadingPathRoute(pathname)).toBe(false);
      expect(isFullScreenRoute(pathname)).toBe(false);
    }
    expect(isPreviewRoute('/author/preview/v2/lives/abc/read/def')).toBe(true);
  });
});

describe('isReaderV2Route', () => {
  it('is true for a life being read in reader v2, in a release and in the author’s preview', () => {
    for (const pathname of [
      '/r/7/v2/lives/abc/read',
      '/r/7/v2/lives/abc/read/',
      '/r/7/v2/lives/abc/read/def',
      '/r/7/v2/lives/abc/read/def?order=time&as=everyone',
      '/author/preview/v2/lives/abc/read',
      '/author/preview/v2/lives/abc/read/def',
    ]) {
      expect(isReaderV2Route(pathname)).toBe(true);
    }
  });

  it('is false for every other page, including the current reader and the life’s own page', () => {
    for (const pathname of [
      '/',
      '/r/7/lives/abc/read/def',
      '/r/7/lives/abc',
      '/r/7/v2/lives/abc',
      '/r/7/v2/lives/abc/read/def/more',
      '/r/7/v2/paths/abc/read/1',
      '/r/7/weave',
      '/v2/lives/abc/read',
      '/author/v2/lives/abc/read',
      '/author/preview/lives/abc/read/def',
    ]) {
      expect(isReaderV2Route(pathname)).toBe(false);
    }
    expect(isReaderV2Route(null)).toBe(false);
  });
});

describe('isReadingPathRoute', () => {
  it('is true for a reading path being read, at a step, with or without a query', () => {
    expect(isReadingPathRoute('/r/7/paths/abc/read')).toBe(true);
    expect(isReadingPathRoute('/r/7/paths/abc/read/def')).toBe(true);
    expect(isReadingPathRoute('/r/7/paths/abc/read/def/?dates=ce')).toBe(true);
  });

  it('is false for every other page, including a life being read', () => {
    for (const pathname of [
      '/',
      '/r/7/paths/abc',
      '/r/7/paths/abc/read/def/more',
      '/r/7/lives/abc/read',
      '/paths/abc/read',
      '/author/r/7/paths/abc/read',
    ]) {
      expect(isReadingPathRoute(pathname)).toBe(false);
    }
    expect(isReadingPathRoute(null)).toBe(false);
    expect(isReadingRoute('/r/7/paths/abc/read')).toBe(false);
  });
});

describe('the author’s preview', () => {
  it('has the same full-screen and reading pages as a release, under /author/preview', () => {
    expect(isFullScreenRoute('/author/preview/weave?entities=a')).toBe(true);
    expect(isReadingRoute('/author/preview/lives/abc/read/def')).toBe(true);
    expect(isReadingPathRoute('/author/preview/paths/abc/read/2')).toBe(true);
    expect(isFullScreenRoute('/author/preview/lives/abc')).toBe(false);
    expect(isFullScreenRoute('/author/weave')).toBe(false);
  });

  it('is recognised by its path alone', () => {
    for (const pathname of [
      '/author/preview',
      '/author/preview/',
      '/author/preview/lives/abc',
      '/author/preview?x=1',
    ]) {
      expect(isPreviewRoute(pathname)).toBe(true);
    }
    for (const pathname of [
      '/author/previews',
      '/author',
      '/author/entities',
      '/r/7/weave',
      null,
    ]) {
      expect(isPreviewRoute(pathname)).toBe(false);
    }
  });
});

describe('isMoreRoute', () => {
  it('is true for the Qur’an and hadith of any release, and the pages the More sheet lists', () => {
    for (const pathname of [
      '/latest/quran',
      '/latest/hadith',
      '/r/1/quran',
      '/r/1/quran/8',
      '/r/12/hadith',
      '/r/1/hadith/abu-dawud',
      '/author/preview/quran/2',
      '/how-dates-work',
      '/sources-and-method',
      '/privacy',
    ]) {
      expect(isMoreRoute(pathname)).toBe(true);
    }
  });

  it('is false for the other tabs and for pages that only look alike', () => {
    for (const pathname of [
      '/',
      '/lives',
      '/search',
      '/weaves/v2',
      '/r/1/lives/x',
      '/r/1/quranic',
      '/r/1/lives/x/quran',
      '/privacy-policy',
      null,
    ]) {
      expect(isMoreRoute(pathname)).toBe(false);
    }
  });
});
