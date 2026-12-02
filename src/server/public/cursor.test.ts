import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { deriveSigningKey } from '@/server/helpers/cursor';

import { decodeCursor, encodeCursor } from './cursor';

const key = deriveSigningKey('secret', 'tw-cursor-v1');
const shape = z.strictObject({ at: z.number() });
const token = () => encodeCursor(key, { release: 3, scope: 'list:a', position: { at: 5 } });
const decode = (value: string, expected = { release: 3, scope: 'list:a' }, k = key) =>
  decodeCursor(k, value, expected, shape);

describe('a public cursor', () => {
  it('gives back the position it was made with, for its own release and scope', () => {
    expect(decode(token())).toEqual({ at: 5 });
  });

  it('is refused for another release or another scope', () => {
    expect(() => decode(token(), { release: 4, scope: 'list:a' })).toThrow(
      expect.objectContaining({ code: 'bad_request' }),
    );
    expect(() => decode(token(), { release: 3, scope: 'list:b' })).toThrow(
      expect.objectContaining({ code: 'bad_request' }),
    );
  });

  it('is refused when edited, signed with another key, or of another position shape', () => {
    const [body = '', signature = ''] = token().split('.');
    const edited = Buffer.from(
      JSON.stringify({ v: 1, release: 3, scope: 'list:a', position: { at: 6 } }),
    ).toString('base64url');
    for (const bad of [`${edited}.${signature}`, body, 'junk', '']) {
      expect(() => decode(bad)).toThrow(expect.objectContaining({ code: 'bad_request' }));
    }
    expect(() => decode(token(), undefined, deriveSigningKey('other', 'tw-cursor-v1'))).toThrow(
      expect.objectContaining({ code: 'bad_request' }),
    );
    const wrong = encodeCursor(key, { release: 3, scope: 'list:a', position: { at: 'x' } });
    expect(() => decode(wrong)).toThrow(expect.objectContaining({ code: 'bad_request' }));
  });
});
