import { describe, expect, it } from 'vitest';

import { chosenSlug, slugError, slugOf, slugWords } from './new-entity';

describe('slugOf', () => {
  it('makes lowercase words joined by hyphens, from any Latin name', () => {
    expect(slugOf('Abū Bakr al-Ṣiddīq', 'abcdef12-0000')).toBe('abu-bakr-al-siddiq-abcdef12');
    expect(slugOf('ʿAlī ibn Abī Ṭālib', 'abcdef12-0000')).toBe('ali-ibn-abi-talib-abcdef12');
  });

  it('falls back to a plain word when the name has no Latin letters', () => {
    expect(slugOf('أبو بكر', 'abcdef12-0000')).toBe('entity-abcdef12');
  });
});

describe('the address of a new record', () => {
  it('is the one typed, trimmed, else the one made from the name', () => {
    expect(chosenSlug(' ali-and-umar ', 'Two lives', 'abcdef12-0000', 'comparison')).toBe(
      'ali-and-umar',
    );
    expect(chosenSlug('  ', 'Two lives', 'abcdef12-0000', 'comparison')).toBe('two-lives-abcdef12');
  });

  it('is wrong only when something is typed that is not a slug', () => {
    expect(slugError('')).toBeUndefined();
    expect(slugError(' ali-and-umar ')).toBeUndefined();
    expect(slugError('Not A Slug')).toBeDefined();
  });
});

describe('slugWords', () => {
  it('is the words of the name alone, so the same name always gives the same address', () => {
    expect(slugWords('The Hijra', 'event')).toBe('the-hijra');
    expect(slugWords('Meeting at the Saqīfah of Banū Sāʿidah', 'event')).toBe(
      'meeting-at-the-saqifah-of-banu-saidah',
    );
    expect(slugWords('أبو بكر', 'event')).toBe('event');
  });
});
