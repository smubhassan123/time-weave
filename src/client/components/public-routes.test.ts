import { describe, expect, it } from 'vitest';

import { isFullScreenRoute } from './public-routes';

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
