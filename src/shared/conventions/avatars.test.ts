import { describe, expect, it } from 'vitest';

import { entityTypeSchema } from '@/shared/model';

import { avatarKindOf } from './avatars';
import { honorificKeySchema } from './honorifics';

describe('avatarKindOf', () => {
  it('draws every honorific by its own kind', () => {
    for (const key of honorificKeySchema.options) {
      expect(avatarKindOf('person', key)).toBe(key);
    }
  });

  it('draws a life without an honorific by its entity type', () => {
    for (const type of entityTypeSchema.options) {
      expect(avatarKindOf(type, null)).toBe(type);
    }
  });

  it('lets the honorific win over the entity type', () => {
    expect(avatarKindOf('polity', 'the-prophet')).toBe('the-prophet');
    expect(avatarKindOf('group', 'companion')).toBe('companion');
    expect(avatarKindOf('polity', 'companion-female')).toBe('companion-female');
  });

  it('falls back to the entity type for a key it does not know', () => {
    expect(avatarKindOf('person', 'caliph')).toBe('person');
    expect(avatarKindOf('group', '')).toBe('group');
  });
});
