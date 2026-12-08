import { describe, expect, it } from 'vitest';

import { isFullScreenRoute, isReadingPathRoute, isReadingRoute } from './public-routes';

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
