import 'server-only';

import { createHash } from 'node:crypto';

/**
 * JSON with every object's keys in sorted order, so equal data always gives the same text,
 * however its keys were inserted. Arrays keep their order: the caller sorts the ones whose order
 * must not matter. Only JSON values are accepted (no `undefined`, `bigint`, or functions).
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) {
      return inner;
    }
    return Object.fromEntries(
      Object.entries(inner).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
  });
}

/** The SHA-256 of the canonical JSON of a value, as 64 lowercase hex digits. */
export function hashJson(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}
