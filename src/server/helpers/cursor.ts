import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Signed, opaque tokens for paging: `base64url(json).base64url(hmac)`. The token says nothing a
 * reader could edit and still be believed: any change to the JSON or the signature fails
 * `verifySigned`.
 */

/** A signing key derived from a server secret, so no variable of its own is needed. */
export function deriveSigningKey(secret: string, purpose: string): Buffer {
  return createHmac('sha256', secret).update(purpose).digest();
}

function signature(key: Buffer, body: string): Buffer {
  return createHmac('sha256', key).update(body).digest();
}

export function sign(key: Buffer, payload: unknown): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${signature(key, body).toString('base64url')}`;
}

/** The signed JSON, or `null` when the token is not one this key signed. */
export function verifySigned(key: Buffer, token: string): unknown {
  const parts = token.split('.');
  const [body, given] = parts;
  if (parts.length !== 2 || body === undefined || given === undefined) {
    return null;
  }
  const expected = signature(key, body);
  const actual = Buffer.from(given, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown;
  } catch {
    return null;
  }
}
