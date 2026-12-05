import { describe, expect, it } from 'vitest';

import { sha256Hex } from './sha256-hex';

describe('sha256Hex', () => {
  it('is the SHA-256 of the bytes, in lowercase hex', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(sha256Hex(new Uint8Array())).toMatch(/^e3b0c44298fc1c149afbf4c8996fb924/);
  });
});
