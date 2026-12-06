import { describe, expect, it } from 'vitest';

import { emptyDateForm } from '@/shared/authoring';
import { workspaceEditSchema } from '@/shared/model';
import type { EventVersion, ImportDraft, Operation } from '@/shared/model';

import { planEventEdit } from './event-edit';
import { NEW_EVENT_FIELDS } from './event-form';
import { eventImportOf, withImport } from './event-import';
import { newEventRuleDraft, ruleOfDraft } from './event-rules';
import type { EventRuleDraft } from './event-rules';
import { PERSON2_ID, PERSON_ID, SOURCE_ID } from './testing/events';

const EVENT = '60000000-0000-4000-8000-000000000001';
const NEW_SOURCE = '60000000-0000-4000-8000-000000000002';
const PASSAGE = '60000000-0000-4000-8000-000000000003';
const PART = '60000000-0000-4000-8000-000000000004';
const RULE = '60000000-0000-4000-8000-000000000005';

const story: EventVersion['body'] = {
  schemaVersion: 1,
  doc: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Story.' }] }],
  },
};

const create: Operation = {
  op: 'create_event',
  slug: 'battle-of-badr',
  version: {
    eventId: EVENT,
    title: 'Battle of Badr',
    titleAr: null,
    summary: 'The first great battle.',
    body: story,
    kind: 'duration',
    displayClass: 'period',
    placeId: null,
    look: 'default',
  },
  citations: [{ sourceId: SOURCE_ID, locator: 'p. 12' }, { sourceId: NEW_SOURCE }],
};

const participation: Operation = {
  op: 'save_participation',
  participationId: PART,
  version: {
    entityId: PERSON_ID,
    eventId: EVENT,
    roleKey: 'commander',
    roleLabel: null,
    headline: null,
    narrative: null,
    editorialOrder: 0,
    impliedRulesEnabled: true,
  },
  citations: [],
};

const dateRule = ruleOfDraft(
  {
    ...newEventRuleDraft('date', RULE),
    endpoint: 'start',
    date: {
      ...emptyDateForm(),
      calendar: 'hijri',
      from: { precision: 'day', era: 'ce', year: '2', month: '9', day: '17' },
    },
  } as EventRuleDraft,
  { eventId: EVENT, kind: 'duration' },
);
if (!dateRule.ok) {
  throw new Error(dateRule.message);
}
const date: Operation = { op: 'save_rule', ruleId: RULE, rule: dateRule.rule, citations: [] };

const passage: Operation = {
  op: 'create_passage',
  passageId: PASSAGE,
  slug: 'quran-33-9-10-60000000',
  version: {
    reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
    transliteration: null,
    translation: 'Remember the favour of God.',
    sourceId: null,
    note: null,
    eraKey: null,
  },
  links: [{ eventId: EVENT, relation: 'about' }],
};

const draft = (patch: Partial<ImportDraft> = {}): ImportDraft => ({
  eventId: EVENT,
  slug: 'battle-of-badr',
  operations: [
    {
      op: 'save_source',
      sourceId: NEW_SOURCE,
      version: {
        kind: 'book',
        title: 'A New Book',
        author: null,
        locator: null,
        assetId: null,
        url: null,
        note: null,
      },
    },
    create,
    participation,
    date,
    passage,
  ],
  people: [],
  place: null,
  ...patch,
});

let next = 0;
const newId = () => `70000000-0000-4000-8000-${String((next += 1)).padStart(12, '0')}`;
const known = [{ id: SOURCE_ID, title: 'Al-Ṭabarī, Tārīkh' }];
const collections = [{ key: 'bukhari', nameEn: 'Bukhari' }];

function filled(patch: Partial<ImportDraft> = {}) {
  const imported = eventImportOf(draft(patch), known, collections, newId);
  if (imported === null) {
    throw new Error('expected a form');
  }
  return imported;
}

describe('the new event form of a dropped file', () => {
  it('fills the title, kind, story, sources, participants, and dates, as a typed event has them', () => {
    const { form, eventId, slug, summary } = filled();
    expect(eventId).toBe(EVENT);
    expect(slug).toBe('battle-of-badr');
    expect(summary).toBe('The first great battle.');
    expect(form).toMatchObject({
      title: 'Battle of Badr',
      kind: 'duration',
      displayClass: 'period',
      readiness: 'draft',
      body: story,
      citations: [{ sourceId: SOURCE_ID, locator: 'p. 12' }, { sourceId: NEW_SOURCE }],
      participants: [{ id: PART, entityId: PERSON_ID, roleKey: 'commander' }],
    });
    const [rule] = form.rules;
    expect(rule).toMatchObject({ id: RULE, kind: 'date', endpoint: 'start' });
    expect(rule?.kind === 'date' && rule.date).toMatchObject({
      calendar: 'hijri',
      from: { year: '2', month: '9', day: '17', precision: 'day' },
    });
  });

  it('keeps the books the workspace lacks as new sources, and the passages for the first save', () => {
    const imported = filled();
    expect(imported.newSources).toEqual([
      { id: NEW_SOURCE, kind: 'book', title: 'A New Book', author: null },
    ]);
    expect(imported.passages).toEqual(['Qur’an 33:9-10 (about)']);
    expect(imported.passageOps).toEqual([passage]);
  });

  it('shows a person it could not match as a row with the person still to choose, flagged, not dropped', () => {
    const { form, flags } = filled({
      people: [
        {
          name: 'Nobody Known',
          role: 'Commander',
          entityId: null,
          roleKey: 'commander',
          reason: 'unknown',
        },
        {
          name: 'The Prophet',
          role: 'Astronaut',
          entityId: PERSON_ID,
          roleKey: null,
          reason: 'unknown',
        },
      ],
    });
    expect(form.participants.map((row) => [row.entityId, row.roleKey])).toEqual([
      [PERSON_ID, 'commander'],
      ['', 'commander'],
      [PERSON_ID, ''],
    ]);
    const [, person, role] = form.participants;
    expect(flags[person?.id ?? '']).toMatchObject({
      name: 'Nobody Known',
      person: { reason: 'unknown' },
      role: null,
    });
    expect(flags[role?.id ?? '']).toMatchObject({
      name: 'The Prophet',
      person: null,
      role: 'Astronaut',
    });
    // The rows keep the order the form shows, after the ones that matched.
    expect(new Set(form.participants.map((row) => row.editorialOrder)).size).toBe(3);
    expect(PERSON2_ID).toBeDefined();
  });

  it('is saved by the editor’s own save, with the file’s address and passages in the same edit', () => {
    const imported = filled();
    const plan = planEventEdit(
      imported.form,
      null,
      { eventId: imported.eventId, kept: { summary: imported.summary }, files: new Map() },
      newId,
    );
    if (!plan.ok || plan.edit === null) {
      throw new Error('expected an edit');
    }
    const edit = workspaceEditSchema.parse(withImport(plan.edit, imported));
    expect(edit.operations.map((operation) => operation.op)).toEqual([
      'create_event',
      'save_participation',
      'save_rule',
      'create_passage',
    ]);
    expect(edit.operations[0]).toMatchObject({
      op: 'create_event',
      slug: 'battle-of-badr',
      version: { title: 'Battle of Badr', summary: 'The first great battle.' },
    });
  });

  it('is the same edit as typing it, but for the address and the passages', () => {
    const imported = filled();
    const typed = planEventEdit(
      imported.form,
      null,
      { eventId: EVENT, kept: NEW_EVENT_FIELDS, files: new Map() },
      newId,
    );
    expect(typed.ok && typed.edit?.operations[0]).toMatchObject({
      op: 'create_event',
      version: { title: 'Battle of Badr', kind: 'duration', body: story },
    });
  });

  it('has no form for a draft with no event', () => {
    expect(
      eventImportOf(draft({ operations: [participation] }), known, collections, newId),
    ).toBeNull();
  });
});
