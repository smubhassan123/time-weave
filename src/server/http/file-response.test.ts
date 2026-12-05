import { describe, expect, it } from 'vitest';

import { fileResponse } from './file-response';

describe('fileResponse', () => {
  it('serves the bytes with their type, never to be sniffed, and cached for a year for a release', async () => {
    const response = fileResponse(new Uint8Array([1, 2, 3]), 'image/png', 'releaseKeyed');
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('cache-control')).toBe(
      'public, max-age=31536000, s-maxage=31536000, immutable',
    );
    expect(response.headers.get('content-security-policy')).toBeNull();
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('sandboxes an SVG', () => {
    const response = fileResponse(new Uint8Array(), 'image/svg+xml', 'noStore');
    expect(response.headers.get('content-security-policy')).toBe('sandbox');
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
