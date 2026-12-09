import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import {
  entityVersionOfForm,
  formOfEditor,
  hasErrors,
  newEntityForm,
  sameForm,
  validateForm,
  withFittingAvatar,
} from './entity-form';
import type { EntityForm } from './entity-form';
import { newRuleDraft } from './lifespan-rules';
import { ENTITY_ID, LIFESPAN_ID, savedPerson } from './testing/builders';

const text = strings.author.entity.editor;

const filled = (patch: Partial<EntityForm> = {}): EntityForm => ({
  ...formOfEditor(savedPerson()),
  ...patch,
});

describe('formOfEditor', () => {
  it('shows a saved person as the author would have typed it', () => {
    const form = formOfEditor(savedPerson());
    expect(form).toMatchObject({
      entityType: 'person',
      aliases: ['al-ʿAtīq'],
      honorificKey: 'companion',
      imageryPolicy: 'default',
      isOngoing: false,
      summary: 'A cloth merchant of Mecca.',
      readiness: 'draft',
      names: { english: 'Abu Bakr', kunya: 'Abū Bakr', nasab: '', arabic: 'أبو بكر' },
    });
    expect(form.rules.map((rule) => rule.kind)).toEqual(['date', 'age']);
  });

  it('shows no honorific and no summary as empty', () => {
    const person = savedPerson();
    const form = formOfEditor({
      ...person,
      version: { ...person.version, honorificKey: null, summary: null },
    });
    expect(form).toMatchObject({ honorificKey: '', summary: '' });
  });
});

describe('newEntityForm', () => {
  it('is an empty draft with the default imagery policy and no rules', () => {
    expect(newEntityForm('group')).toMatchObject({
      entityType: 'group',
      aliases: [],
      honorificKey: '',
      avatarKey: '',
      imageryPolicy: 'default',
      isOngoing: false,
      readiness: 'draft',
      rules: [],
    });
  });
});

describe('entityVersionOfForm', () => {
  it('maps the form to the version the service stores, with the display name from the name readers see', () => {
    const version = entityVersionOfForm(filled(), ENTITY_ID);
    expect(version).toEqual({
      entityId: ENTITY_ID,
      displayName: 'Abu Bakr',
      names: {
        version: 1,
        ism: 'ʿAbd Allāh',
        kunya: 'Abū Bakr',
        laqab: 'al-Ṣiddīq',
        arabic: 'أبو بكر',
        english: 'Abu Bakr',
      },
      aliases: ['al-ʿAtīq'],
      summary: 'A cloth merchant of Mecca.',
      about: null,
      isOngoing: false,
      honorificKey: 'companion',
      avatarKey: null,
      imageryPolicy: 'default',
    });
  });

  it('stores no honorific as null, a blank summary as null, and drops blank aliases', () => {
    const version = entityVersionOfForm(
      filled({ honorificKey: '', summary: '   ', aliases: ['  ', ' al-ʿAtīq '] }),
      ENTITY_ID,
    );
    expect(version).toMatchObject({ honorificKey: null, summary: null, aliases: ['al-ʿAtīq'] });
  });

  it('stores no avatar choice as null and a chosen avatar as its key', () => {
    expect(entityVersionOfForm(filled({ avatarKey: '' }), ENTITY_ID).avatarKey).toBeNull();
    expect(entityVersionOfForm(filled({ avatarKey: 'star-badr' }), ENTITY_ID).avatarKey).toBe(
      'star-badr',
    );
    const saved = savedPerson();
    expect(formOfEditor(saved).avatarKey).toBe('');
    expect(
      formOfEditor({ ...saved, version: { ...saved.version, avatarKey: 'star-ten' } }).avatarKey,
    ).toBe('star-ten');
  });

  it('drops an avatar that is not one of its kind’s choices, and keeps one that is', () => {
    const companion = filled({ honorificKey: 'companion', avatarKey: 'star-caliph' });
    expect(withFittingAvatar(companion)).toBe(companion);
    expect(withFittingAvatar({ ...companion, honorificKey: '' }).avatarKey).toBe('');
    expect(withFittingAvatar({ ...companion, honorificKey: 'companion-female' }).avatarKey).toBe(
      '',
    );
    expect(withFittingAvatar({ ...companion, avatarKey: '' }).avatarKey).toBe('');
    expect(withFittingAvatar({ ...companion, avatarKey: 'nonsense' }).avatarKey).toBe('');
  });

  it('stores the About the form holds', () => {
    const about = {
      schemaVersion: 1 as const,
      doc: { type: 'doc' as const, content: [{ type: 'paragraph' as const }] },
    };
    expect(entityVersionOfForm(filled({ about }), ENTITY_ID).about).toBe(about);
    expect(entityVersionOfForm(filled(), ENTITY_ID).about).toBeNull();
  });

  it('lets only a polity or a group still exist today', () => {
    expect(entityVersionOfForm(filled({ isOngoing: true }), ENTITY_ID).isOngoing).toBe(false);
    expect(
      entityVersionOfForm(filled({ entityType: 'group', isOngoing: true }), ENTITY_ID).isOngoing,
    ).toBe(true);
  });
});

describe('validateForm', () => {
  it('accepts a saved person', () => {
    expect(hasErrors(validateForm(filled(), LIFESPAN_ID))).toBe(false);
  });

  it('words each name problem on its part', () => {
    const form = filled();
    const errors = validateForm(
      { ...form, names: { ...form.names, english: '', kunya: 'Abū Bakr ﷺ' } },
      LIFESPAN_ID,
    );
    expect(errors.names).toEqual({
      english: strings.author.entity.editor.names.errors.required,
      kunya: strings.author.entity.editor.names.errors.honorific,
    });
    expect(hasErrors(errors)).toBe(true);
  });

  it('refuses pictures of a prophet', () => {
    expect(
      validateForm(filled({ honorificKey: 'the-prophet', imageryPolicy: 'allowed' }), LIFESPAN_ID)
        .imagery,
    ).toBe(text.type.imageryProphet);
    expect(
      validateForm(filled({ honorificKey: 'companion', imageryPolicy: 'allowed' }), LIFESPAN_ID)
        .imagery,
    ).toBeUndefined();
  });

  it('keys a rule that is not finished by its id', () => {
    const draft = newRuleDraft('end', '00000000-0000-4000-8000-0000000000f1');
    const errors = validateForm(filled({ rules: [...filled().rules, draft] }), LIFESPAN_ID);
    expect(Object.keys(errors.rules)).toEqual([draft.id]);
  });

  it('refuses a lifespan that continues but has an end date or an age', () => {
    const ongoing = filled({ entityType: 'group', isOngoing: true });
    expect(validateForm(ongoing, LIFESPAN_ID).ongoing).toBeDefined();
    const startOnly = filled({
      entityType: 'group',
      isOngoing: true,
      rules: filled().rules.filter((rule) => rule.kind === 'date'),
    });
    expect(validateForm(startOnly, LIFESPAN_ID).ongoing).toBeUndefined();
    expect(validateForm(filled({ rules: [] }), LIFESPAN_ID).ongoing).toBeUndefined();
  });
});

describe('sameForm', () => {
  it('is true for forms that say the same thing, and false after any change', () => {
    expect(sameForm(filled(), filled())).toBe(true);
    expect(sameForm(filled(), filled({ summary: 'More.' }))).toBe(false);
    expect(sameForm(filled(), filled({ rules: [] }))).toBe(false);
  });
});
