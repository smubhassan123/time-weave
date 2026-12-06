import { describe, expect, it } from 'vitest';

import { planPassageEdit } from './passage-edit';
import { newPassageForm } from './passage-form';
import type { PassageForm } from './passage-form';

const ID = '00000000-0000-4000-8000-0000000000d1';
const collections = [{ key: 'bukhari', nameEn: 'Bukhari' }];

const verse = (patch: Partial<PassageForm> = {}): PassageForm => ({
  ...newPassageForm(),
  surah: '33',
  firstAyah: '9',
  lastAyah: '10',
  arabic: 'نص',
  translation: 'O you who believe',
  ...patch,
});

describe('planning a passage edit', () => {
  it('creates a new passage as one operation, with a slug from its reference and no links', () => {
    const plan = planPassageEdit(verse(), null, ID, 0, collections);
    expect(plan).toMatchObject({
      ok: true,
      edit: {
        summary: 'Created passage “Qur’an 33:9-10”',
        operations: [{ op: 'create_passage', passageId: ID, links: [] }],
      },
    });
    expect(plan.ok && plan.edit?.operations[0]).toMatchObject({
      slug: 'quran-33-9-10-00000000',
    });
  });

  it('slugs a hadith by its collection and number', () => {
    const plan = planPassageEdit(
      {
        ...newPassageForm('hadith'),
        collectionKey: 'bukhari',
        number: '3041',
        arabic: 'x',
        translation: 'y',
      },
      null,
      ID,
      0,
      collections,
    );
    expect(plan.ok && plan.edit?.operations[0]).toMatchObject({
      slug: 'hadith-bukhari-3041-00000000',
    });
  });

  it('refuses a form with problems, and says nothing to save for one that did not change', () => {
    expect(planPassageEdit(verse({ lastAyah: '99' }), null, ID, 0, collections)).toMatchObject({
      ok: false,
      errors: { lastAyah: expect.any(String) as string },
    });
    expect(planPassageEdit(verse(), verse(), ID, 0, collections)).toEqual({ ok: true, edit: null });
  });

  it('saves the next revision without stating links, so the links it has are kept', () => {
    const plan = planPassageEdit(verse({ translation: 'Believers' }), verse(), ID, 2, collections);
    expect(plan.ok && plan.edit?.operations).toEqual([
      expect.objectContaining({ op: 'save_passage', passageId: ID }),
    ]);
    expect(plan.ok && plan.edit?.operations[0]).not.toHaveProperty('links');
  });

  it('marks it ready with its own operation, and only that when nothing else changed', () => {
    const plan = planPassageEdit(verse({ readiness: 'ready' }), verse(), ID, 0, collections);
    expect(plan.ok && plan.edit?.operations).toEqual([
      { op: 'set_readiness', type: 'passage', id: ID, readiness: 'ready' },
    ]);
  });

  it('refuses an era while it is linked to events, so a bad passage is not sent', () => {
    expect(
      planPassageEdit(verse({ eraKey: 'meccan-phase' }), verse(), ID, 1, collections),
    ).toMatchObject({ ok: false, errors: { placement: expect.any(String) as string } });
  });
});
