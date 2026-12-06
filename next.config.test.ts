import { describe, expect, it } from 'vitest';

import nextConfig, { securityHeaders } from './next.config';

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
