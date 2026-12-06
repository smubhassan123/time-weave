import { describe, expect, it } from 'vitest';

import robots, { AI_CRAWLERS } from './robots';

describe('robots.txt', () => {
  it('keeps AI crawlers out of the whole site and every crawler out of the author pages', () => {
    expect(robots().rules).toEqual([
      { userAgent: [...AI_CRAWLERS], disallow: '/' },
      { userAgent: '*', disallow: '/author' },
    ]);
  });
});
