import { describe, expect, it } from 'vitest';

import { entityTypeSchema } from '@/shared/model';

import { avatarChoicesOf, avatarKindOf, avatarOf } from './avatars';
import type { AvatarKind } from './avatars';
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

const CHOICES: Record<AvatarKind, readonly string[]> = {
  'the-prophet': ['khatam-gilt'],
  prophet: ['khatam-silver'],
  companion: ['star', 'star-caliph', 'star-ten', 'star-family', 'star-badr'],
  'companion-female': ['rosette', 'rosette-family', 'rosette-mothers'],
  person: ['line', 'point', 'ring', 'arc'],
  polity: ['arch'],
  group: ['circles'],
};

describe('avatarChoicesOf', () => {
  it('lists the avatars of every kind, the kind’s default first', () => {
    const kinds = [...honorificKeySchema.options, ...entityTypeSchema.options];
    expect(Object.keys(CHOICES).sort()).toEqual([...kinds].sort());
    for (const kind of kinds) {
      expect(avatarChoicesOf(kind), kind).toEqual(CHOICES[kind]);
    }
  });

  it('gives a key to one kind only, in the stored key’s format', () => {
    const all = Object.values(CHOICES).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const key of all) {
      expect(key).toMatch(/^[a-z][a-z0-9_-]*$/);
    }
  });
});

describe('avatarOf', () => {
  it('keeps a key that is one of the kind’s choices', () => {
    expect(avatarOf('person', 'companion', 'star-badr')).toBe('star-badr');
    expect(avatarOf('person', 'companion-female', 'rosette-mothers')).toBe('rosette-mothers');
    expect(avatarOf('person', null, 'arc')).toBe('arc');
  });

  it('falls back to the kind’s default for no key', () => {
    expect(avatarOf('person', 'companion', null)).toBe('star');
    expect(avatarOf('person', 'companion-female', null)).toBe('rosette');
    expect(avatarOf('person', 'the-prophet', null)).toBe('khatam-gilt');
    expect(avatarOf('person', 'prophet', null)).toBe('khatam-silver');
    expect(avatarOf('person', null, null)).toBe('line');
    expect(avatarOf('polity', null, null)).toBe('arch');
    expect(avatarOf('group', null, null)).toBe('circles');
  });

  it('falls back to the default for a key it does not know', () => {
    expect(avatarOf('person', 'companion', 'star-unknown')).toBe('star');
    expect(avatarOf('person', null, '')).toBe('line');
  });

  it('falls back to the default for the key of another kind', () => {
    expect(avatarOf('person', 'companion', 'rosette-family')).toBe('star');
    expect(avatarOf('person', 'companion-female', 'star-caliph')).toBe('rosette');
    expect(avatarOf('person', null, 'star')).toBe('line');
    expect(avatarOf('polity', null, 'line')).toBe('arch');
    expect(avatarOf('person', 'the-prophet', 'khatam-silver')).toBe('khatam-gilt');
  });

  it('follows the honorific over the entity type, as the kind does', () => {
    expect(avatarOf('group', 'companion', 'star-ten')).toBe('star-ten');
    expect(avatarOf('group', 'companion', 'circles')).toBe('star');
  });
});
