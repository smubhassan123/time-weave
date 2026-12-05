import { describe, expect, it } from 'vitest';

import { sniffMediaType } from './sniff-media-type';

const bytes = (...values: (number | string)[]): Uint8Array =>
  Uint8Array.from(
    values.flatMap((value) =>
      typeof value === 'number' ? [value] : [...value].map((char) => char.charCodeAt(0)),
    ),
  );

describe('sniffMediaType', () => {
  it.each([
    ['image/png', bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0)],
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)],
    ['image/gif', bytes('GIF89a', 1, 0)],
    ['image/gif', bytes('GIF87a', 1, 0)],
    ['image/webp', bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 ')],
    ['application/pdf', bytes('%PDF-1.7\n')],
    ['image/svg+xml', bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
  ])('reads %s from its signature', (type, content) => {
    expect(sniffMediaType(content)).toBe(type);
  });

  it('knows nothing else, whatever a name or a claimed type says', () => {
    expect(sniffMediaType(bytes('MZ', 0, 0))).toBeNull();
    expect(sniffMediaType(bytes('<html><script>alert(1)</script>'))).toBeNull();
    expect(sniffMediaType(bytes('RIFF', 0, 0, 0, 0, 'WAVEfmt '))).toBeNull();
    expect(sniffMediaType(new Uint8Array())).toBeNull();
  });
});
