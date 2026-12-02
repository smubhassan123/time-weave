import { describe, expect, it } from 'vitest';

import { deriveSigningKey, sign, verifySigned } from './cursor';

const key = deriveSigningKey('secret', 'tw-cursor-v1');

describe('signed cursors', () => {
  it('give back what was signed', () => {
    expect(verifySigned(key, sign(key, { a: 1, b: ['x'] }))).toEqual({ a: 1, b: ['x'] });
  });

  it('derive a different key for another secret or purpose', () => {
    const token = sign(key, { a: 1 });
    expect(verifySigned(deriveSigningKey('other', 'tw-cursor-v1'), token)).toBeNull();
    expect(verifySigned(deriveSigningKey('secret', 'other'), token)).toBeNull();
  });

  it('refuse a changed body, a changed signature, and text that is not a token', () => {
    const [body = '', signature = ''] = sign(key, { a: 1 }).split('.');
    const forged = Buffer.from(JSON.stringify({ a: 2 })).toString('base64url');
    expect(verifySigned(key, `${forged}.${signature}`)).toBeNull();
    expect(verifySigned(key, `${body}.${signature.slice(1)}A`)).toBeNull();
    expect(verifySigned(key, `${body}.`)).toBeNull();
    expect(verifySigned(key, body)).toBeNull();
    expect(verifySigned(key, 'a.b.c')).toBeNull();
    expect(verifySigned(key, '')).toBeNull();
  });
});
