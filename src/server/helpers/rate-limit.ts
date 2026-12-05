import 'server-only';

/**
 * A fixed-window rate limiter, one per policy (ADR 0004, rule 5: its counters live in memory, never
 * in the database). Each key gets `limit` requests in a window that starts at the key's first
 * request and lasts `windowMs`; the next request after the window starts a new one.
 *
 * It is per server instance and best-effort: every instance counts on its own, and a restart
 * forgets everything. The platform's own rate-limit rule is the layer that holds across
 * instances (docs/operations.md). The clock is passed in, so a test needs no timers.
 *
 * Memory is bounded by `maxKeys`. When the table is full, expired keys are dropped (at most once
 * per window), and if it is still full the oldest key is dropped, so a flood of new keys never
 * grows it.
 */

export interface RateLimiterOptions {
  /** Requests allowed per key in one window. */
  readonly limit: number;
  readonly windowMs: number;
  /** The most keys remembered at once. */
  readonly maxKeys?: number;
}

export type RateLimitResult =
  | { readonly allowed: true; readonly remaining: number }
  | { readonly allowed: false; readonly retryAfterSeconds: number };

export interface RateLimiter {
  /** Counts one request for `key` at `now` (milliseconds) and says whether it is allowed. */
  check(key: string, now: number): RateLimitResult;
  /** How many keys are remembered. */
  size(): number;
}

export const DEFAULT_MAX_KEYS = 10_000;

interface Window {
  readonly start: number;
  count: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs, maxKeys = DEFAULT_MAX_KEYS } = options;
  const windows = new Map<string, Window>();
  let lastSweep = Number.NEGATIVE_INFINITY;

  const expired = (window: Window, now: number) => now - window.start >= windowMs;

  /** Makes room for one new key. */
  function makeRoom(now: number): void {
    if (windows.size < maxKeys) {
      return;
    }
    if (now - lastSweep >= windowMs) {
      lastSweep = now;
      for (const [key, window] of windows) {
        if (expired(window, now)) {
          windows.delete(key);
        }
      }
    }
    // Map keeps insertion order and a key is inserted when its window starts, so the first key
    // is the one whose window is the oldest.
    while (windows.size >= maxKeys) {
      const oldest = windows.keys().next();
      if (oldest.done === true) {
        return;
      }
      windows.delete(oldest.value);
    }
  }

  return {
    check(key, now) {
      const held = windows.get(key);
      if (held !== undefined && !expired(held, now)) {
        if (held.count >= limit) {
          return {
            allowed: false,
            retryAfterSeconds: Math.max(1, Math.ceil((held.start + windowMs - now) / 1000)),
          };
        }
        held.count += 1;
        return { allowed: true, remaining: limit - held.count };
      }
      windows.delete(key);
      makeRoom(now);
      windows.set(key, { start: now, count: 1 });
      return { allowed: true, remaining: limit - 1 };
    },
    size: () => windows.size,
  };
}
