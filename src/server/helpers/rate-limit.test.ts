import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createRateLimiter } from './rate-limit';

const MINUTE = 60_000;

describe('createRateLimiter', () => {
  it('allows up to the limit in a window and refuses the next request', () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: MINUTE });
    expect(limiter.check('a', 0)).toEqual({ allowed: true, remaining: 2 });
    expect(limiter.check('a', 1)).toEqual({ allowed: true, remaining: 1 });
    expect(limiter.check('a', 2)).toEqual({ allowed: true, remaining: 0 });
    expect(limiter.check('a', 3)).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('says how long to wait until the window ends, rounded up and never below one second', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.check('a', 1000);
    expect(limiter.check('a', 1000 + 30_000)).toEqual({ allowed: false, retryAfterSeconds: 30 });
    expect(limiter.check('a', 1000 + 30_001)).toEqual({ allowed: false, retryAfterSeconds: 30 });
    expect(limiter.check('a', 1000 + MINUTE - 1)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
    });
  });

  it('starts a new window once the old one is over, with the full allowance', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: MINUTE });
    limiter.check('a', 0);
    limiter.check('a', 10);
    expect(limiter.check('a', 20).allowed).toBe(false);
    expect(limiter.check('a', MINUTE)).toEqual({ allowed: true, remaining: 1 });
    expect(limiter.check('a', MINUTE + 1)).toEqual({ allowed: true, remaining: 0 });
    expect(limiter.check('a', MINUTE + 2).allowed).toBe(false);
  });

  it('counts each key on its own', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    expect(limiter.check('a', 0).allowed).toBe(true);
    expect(limiter.check('a', 1).allowed).toBe(false);
    expect(limiter.check('b', 2).allowed).toBe(true);
    expect(limiter.check('b', 3).allowed).toBe(false);
  });

  it('does not count a refused request, so waiting out the window is enough', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    limiter.check('a', 0);
    for (let at = 1; at < 1000; at += 100) {
      limiter.check('a', at);
    }
    expect(limiter.check('a', 1000).allowed).toBe(true);
  });

  it('never remembers more keys than maxKeys, dropping the oldest window first', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE, maxKeys: 3 });
    for (const [index, key] of ['a', 'b', 'c', 'd', 'e'].entries()) {
      limiter.check(key, index);
    }
    expect(limiter.size()).toBe(3);
    // 'a' was dropped and starts again; 'e' is still counted.
    expect(limiter.check('e', 10).allowed).toBe(false);
    expect(limiter.check('a', 11).allowed).toBe(true);
  });

  it('drops expired keys before it drops live ones', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });
    limiter.check('old', 0);
    limiter.check('live', 900);
    limiter.check('new', 1500);
    expect(limiter.size()).toBe(2);
    expect(limiter.check('live', 1501).allowed).toBe(false);
  });

  it('stays within maxKeys for any sequence of requests (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(fc.tuple(fc.integer({ min: 0, max: 20 }), fc.integer({ min: 0, max: 50 })), {
          maxLength: 200,
        }),
        (maxKeys, requests) => {
          const limiter = createRateLimiter({ limit: 2, windowMs: 10, maxKeys });
          let now = 0;
          for (const [key, step] of requests) {
            now += step;
            limiter.check(String(key), now);
            expect(limiter.size()).toBeLessThanOrEqual(maxKeys);
          }
        },
      ),
    );
  });

  it('never allows more than the limit per key within one window (property)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 10 }),
        fc.array(fc.integer({ min: 0, max: 999 }), { maxLength: 100 }),
        (limit, times) => {
          const limiter = createRateLimiter({ limit, windowMs: 1000 });
          const allowed = [...times]
            .sort((a, b) => a - b)
            .filter((at) => limiter.check('k', at).allowed);
          expect(allowed.length).toBeLessThanOrEqual(limit);
          expect(allowed.length).toBe(Math.min(limit, times.length));
        },
      ),
    );
  });
});
