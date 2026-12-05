import 'server-only';

/** What a key is when the request names no address at all, so such requests share one allowance. */
export const UNKNOWN_CLIENT = 'unknown';

/**
 * The address of the client that sent a request, for rate-limit keys. On Vercel the platform sets
 * `x-forwarded-for` itself (it overwrites what a client sent), and its first address is the
 * client's. Elsewhere `x-real-ip` is the next best thing. Only the address is used, never a
 * cookie or any other identity, so nothing about a reader is stored (ADR 0001).
 */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded !== undefined && forwarded !== '') {
    return forwarded;
  }
  const real = headers.get('x-real-ip')?.trim();
  return real !== undefined && real !== '' ? real : UNKNOWN_CLIENT;
}
