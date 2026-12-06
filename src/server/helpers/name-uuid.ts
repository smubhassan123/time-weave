import 'server-only';

import { createHash } from 'node:crypto';

/**
 * A uuid made from a name: the same name always gives the same uuid, and it is shaped as a
 * version 5 uuid (a SHA-256 of the name, not RFC 4122's SHA-1 of a namespace and a name). For a
 * record that has no key of its own in a file, so that reading the file again finds it.
 */
export function nameUuid(name: string): string {
  const bytes = createHash('sha256').update(name).digest().subarray(0, 16);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x50;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
