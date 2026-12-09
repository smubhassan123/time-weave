import { describe, expect, it } from 'vitest';

import { entityConventionIssues, entityConventionWarnings } from './entity-checks';

const fine = { honorificKey: null, imageryPolicy: 'default', isOngoing: false };

describe('the conventions an entity version is held to', () => {
  it('has nothing to say about a version that follows them', () => {
    expect(entityConventionIssues(fine, 'person')).toEqual([]);
    expect(entityConventionIssues({ ...fine, honorificKey: 'the-prophet' }, 'person')).toEqual([]);
  });

  it('names each thing that breaks them, with the field it is about', () => {
    expect(entityConventionIssues({ ...fine, honorificKey: 'salawat' }, 'person')).toEqual([
      { column: 'honorificKey', message: expect.stringContaining('"salawat"') as string },
    ]);
    expect(entityConventionIssues({ ...fine, imageryPolicy: 'sometimes' }, 'group')).toEqual([
      { column: 'imageryPolicy', message: expect.stringContaining('"sometimes"') as string },
    ]);
    expect(
      entityConventionIssues(
        { ...fine, honorificKey: 'the-prophet', imageryPolicy: 'allowed' },
        'person',
      ),
    ).toEqual([
      {
        column: 'imageryPolicy',
        message: 'Figurative images of a prophet can never be allowed',
      },
    ]);
  });

  it('lets only a type that can be ongoing be ongoing', () => {
    const ongoing = { ...fine, isOngoing: true };
    expect(entityConventionIssues(ongoing, 'polity')).toEqual([]);
    expect(entityConventionIssues(ongoing, 'group')).toEqual([]);
    expect(entityConventionIssues(ongoing, 'person')).toEqual([
      { column: 'isOngoing', message: 'a person cannot be ongoing' },
    ]);
  });
});

describe('the avatar warning', () => {
  const none = { honorificKey: null, avatarKey: null };

  it('is silent for no avatar and for one of the kind’s choices', () => {
    expect(entityConventionWarnings(none, 'person')).toEqual([]);
    expect(entityConventionWarnings({ honorificKey: null, avatarKey: 'ring' }, 'person')).toEqual(
      [],
    );
    expect(
      entityConventionWarnings({ honorificKey: 'companion', avatarKey: 'star-badr' }, 'person'),
    ).toEqual([]);
    expect(entityConventionWarnings({ honorificKey: null, avatarKey: 'arch' }, 'polity')).toEqual(
      [],
    );
  });

  it('names the key and the kind when the key does not fit, for example after the honorific changed', () => {
    expect(
      entityConventionWarnings({ honorificKey: null, avatarKey: 'star-caliph' }, 'person'),
    ).toEqual([
      {
        column: 'avatarKey',
        message:
          'avatar "star-caliph" is not one of the avatars of a person, so readers see the default',
      },
    ]);
    expect(
      entityConventionWarnings({ honorificKey: 'companion-female', avatarKey: 'star' }, 'person'),
    ).toEqual([
      { column: 'avatarKey', message: expect.stringContaining('a companion-female') as string },
    ]);
    expect(
      entityConventionWarnings({ honorificKey: null, avatarKey: 'nonsense' }, 'group'),
    ).toEqual([{ column: 'avatarKey', message: expect.stringContaining('"nonsense"') as string }]);
  });
});
