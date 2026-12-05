import 'server-only';

import { cacheHeaders } from '@/server/helpers/cache-headers';
import type { CachePolicy } from '@/server/helpers/cache-headers';

/**
 * A stored file as a response (plan 13.1). The type is the asset's own, never guessed:
 * `nosniff` stops a browser from reading it as anything else, and an SVG (a drawing) is
 * sandboxed so that even opened on its own address it can run nothing.
 */
export function fileResponse(bytes: Uint8Array, mediaType: string, cache: CachePolicy): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': mediaType,
      'X-Content-Type-Options': 'nosniff',
      ...(mediaType === 'image/svg+xml' ? { 'Content-Security-Policy': 'sandbox' } : {}),
      ...cacheHeaders(cache),
    },
  });
}
