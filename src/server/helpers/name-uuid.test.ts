import { describe, expect, it } from 'vitest';

import { nameUuid } from './name-uuid';

describe('nameUuid', () => {
  it('gives the same uuid for the same name, and another for another name', () => {
    expect(nameUuid('badr:date')).toBe(nameUuid('badr:date'));
    expect(nameUuid('badr:date')).not.toBe(nameUuid('badr:end'));
  });

  it('is shaped as a version 5 uuid', () => {
    expect(nameUuid('badr:date')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-/,
    );
  });
});
