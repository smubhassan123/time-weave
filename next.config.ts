import type { NextConfig } from 'next';

import { PREVIEW_PATH, PREVIEW_SEGMENT } from './src/shared/model/preview';

/**
 * Headers on every response. There is no full Content-Security-Policy: the pages need inline
 * scripts (the reader's settings run before paint), and a nonce per request would make every page
 * dynamic. What is here costs nothing: no framing by other sites, no MIME sniffing, no full URL
 * sent to other sites, and no access to devices the app never uses.
 */
export const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
] as const;

/**
 * The author's preview (M70) is opened under `/author`, beside the rest of the author's pages,
 * and read from the reader's own routes of the release `preview`. The API comes first, as the
 * pages' pattern would match it too.
 */
export const previewRewrites = [
  { source: `${PREVIEW_PATH}/api/:path*`, destination: `/api/r/${PREVIEW_SEGMENT}/:path*` },
  { source: `${PREVIEW_PATH}/:path*`, destination: `/r/${PREVIEW_SEGMENT}/:path*` },
] as const;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // `next dev` would otherwise append its own block to the hand-written AGENTS.md.
  agentRules: false,
  rewrites() {
    return Promise.resolve([...previewRewrites]);
  },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: [...securityHeaders] }]);
  },
};

export default nextConfig;
