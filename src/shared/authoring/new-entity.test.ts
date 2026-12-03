import { describe, expect, it } from 'vitest';

import { slugOf } from './new-entity';

describe('slugOf', () => {
  it('makes lowercase words joined by hyphens, from any Latin name', () => {
    expect(slugOf('Abū Bakr al-Ṣiddīq', 'abcdef12-0000')).toBe('abu-bakr-al-siddiq-abcdef12');
    expect(slugOf('ʿAlī ibn Abī Ṭālib', 'abcdef12-0000')).toBe('ali-ibn-abi-talib-abcdef12');
  });

  it('falls back to a plain word when the name has no Latin letters', () => {
    expect(slugOf('أبو بكر', 'abcdef12-0000')).toBe('entity-abcdef12');
  });
});
