import { describe, expect, it } from 'vitest';

import nextConfig, { previewRewrites, securityHeaders } from './next.config';

describe('security headers', () => {
  it('are sent on every path', async () => {
    expect(await nextConfig.headers?.()).toEqual([
      { source: '/:path*', headers: [...securityHeaders] },
    ]);
  });

  it('forbid framing and sniffing', () => {
    expect(securityHeaders).toContainEqual({ key: 'X-Frame-Options', value: 'DENY' });
    expect(securityHeaders).toContainEqual({ key: 'X-Content-Type-Options', value: 'nosniff' });
  });
});

describe('preview rewrites', () => {
  it('opens the preview under /author, from the routes of the release `preview`', async () => {
    expect(await nextConfig.rewrites?.()).toEqual([
      { source: '/author/preview/api/:path*', destination: '/api/r/preview/:path*' },
      { source: '/author/preview/:path*', destination: '/r/preview/:path*' },
    ]);
  });

  it('lists the API first, which the pages’ pattern would match as well', () => {
    expect(previewRewrites[0].source).toContain('/api/');
  });
});
