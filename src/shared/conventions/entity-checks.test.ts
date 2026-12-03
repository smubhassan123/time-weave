import { describe, expect, it } from 'vitest';

import { entityConventionIssues } from './entity-checks';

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
