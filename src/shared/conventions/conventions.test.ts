import { describe, expect, it } from 'vitest';

import {
  defaultDisplaySettings,
  entityTypeSchema,
  identifierSchema,
  passageEraKeySchema,
} from '@/shared/model';

import { defaultDisplayCalendars, displayDefaults } from './display';
import { entityTypeConventions } from './entity-types';
import { starterEras } from './eras';
import { containsHonorific, honorificKeySchema, honorifics } from './honorifics';
import {
  ALWAYS_ALLOWED_IMAGE_KINDS,
  allowsFigurativeImages,
  imageryPolicies,
  imageryPolicyIssue,
  imageryPolicySchema,
} from './imagery';
import { pageLookOf, pageLookSchema, pageLooks } from './page-looks';
import { CONVENTIONS_VERSION } from './version';

describe('conventions version', () => {
  it('is a non-empty string', () => {
    expect(CONVENTIONS_VERSION).toBe('islamic-history-4');
  });
});

describe('entity types', () => {
  it('cover every model entity type with lifespan names', () => {
    expect(Object.keys(entityTypeConventions).sort()).toEqual([...entityTypeSchema.options].sort());
    expect(entityTypeConventions.person.lifespan.start.label).toBe('Birth');
    expect(entityTypeConventions.person.lifespan.end.label).toBe('Death');
    expect(entityTypeConventions.polity.lifespan.start.label).toBe('Founding');
    expect(entityTypeConventions.group.lifespan.start.label).toBe('Emergence');
  });

  it('let only polities and groups still exist today', () => {
    expect(entityTypeConventions.person.canBeOngoing).toBe(false);
    expect(entityTypeConventions.polity.canBeOngoing).toBe(true);
    expect(entityTypeConventions.group.canBeOngoing).toBe(true);
  });
});

describe('honorifics', () => {
  it('have keys the database accepts and a label and form for every display form', () => {
    for (const [key, honorific] of Object.entries(honorifics)) {
      expect(identifierSchema.safeParse(key).success).toBe(true);
      expect(honorific.label).not.toBe('');
      expect(Object.keys(honorific.forms).sort()).toEqual(['abbreviation', 'english', 'ligature']);
    }
    expect(honorificKeySchema.options).toEqual(Object.keys(honorifics));
  });

  it('are found in text in every form and never in plain names', () => {
    for (const honorific of Object.values(honorifics)) {
      for (const form of Object.values(honorific.forms)) {
        expect(containsHonorific(`Abu Bakr ${form}`)).toBe(true);
      }
    }
    expect(containsHonorific('Abu Bakr ﷺ')).toBe(true);
    expect(containsHonorific('محمد صلى الله عليه وسلم')).toBe(true);
    expect(containsHonorific('Abū Bakr al-Ṣiddīq')).toBe(false);
    expect(containsHonorific('أبو بكر الصديق')).toBe(false);
  });
});

describe('imagery policy', () => {
  it('has keys the database accepts', () => {
    for (const key of Object.keys(imageryPolicies)) {
      expect(identifierSchema.safeParse(key).success).toBe(true);
    }
    expect(imageryPolicySchema.options).toEqual(['default', 'allowed']);
  });

  it('only allows figurative images when the author allowed them', () => {
    expect(allowsFigurativeImages('default')).toBe(false);
    expect(allowsFigurativeImages('allowed')).toBe(true);
  });

  it('never lets a prophet have figurative images', () => {
    expect(imageryPolicyIssue('the-prophet', 'allowed')).not.toBeNull();
    expect(imageryPolicyIssue('prophet', 'allowed')).not.toBeNull();
    expect(imageryPolicyIssue('the-prophet', 'default')).toBeNull();
    expect(imageryPolicyIssue('companion', 'allowed')).toBeNull();
    expect(imageryPolicyIssue(null, 'allowed')).toBeNull();
  });

  it('lists the image kinds that are always allowed', () => {
    expect(ALWAYS_ALLOWED_IMAGE_KINDS).toEqual([
      'calligraphy',
      'map',
      'place',
      'manuscript',
      'object',
    ]);
  });
});

describe('starter eras', () => {
  it('have unique keys and parents that exist', () => {
    const keys = starterEras.map((era) => era.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const era of starterEras) {
      if ('parentKey' in era) {
        expect(keys).toContain(era.parentKey);
      }
    }
    expect(keys).toHaveLength(7);
  });

  it('include the two phases a passage can be placed in (M52)', () => {
    const keys: string[] = starterEras.map((era) => era.key);
    for (const key of passageEraKeySchema.options) {
      expect(keys).toContain(key);
    }
  });
});

describe('display defaults', () => {
  it('show AH then CE with lunar ages', () => {
    expect(defaultDisplayCalendars).toEqual(['hijri', 'ce']);
    expect(displayDefaults.ages).toBe(defaultDisplaySettings.ages);
    expect(displayDefaults.ages).toBe('lunar');
  });
});

describe('page looks', () => {
  it('start with the default look, which is the database default', () => {
    expect(Object.keys(pageLooks)[0]).toBe('default');
    expect(pageLooks.default.label).toBe('Plain vellum');
  });

  it('are keys the database accepts for an event look', () => {
    for (const key of Object.keys(pageLooks)) {
      expect(key).toMatch(/^[a-z][a-z0-9_-]*$/);
      expect(identifierSchema.safeParse(key).success).toBe(true);
    }
  });

  it('read a stored key, and say so when a key is not one of them', () => {
    expect(pageLookSchema.options).toEqual(['default', 'night_stars', 'earth_dust', 'event_image']);
    expect(pageLookOf('night_stars')).toBe('night_stars');
    expect(pageLookOf('vellum')).toBeNull();
  });
});
