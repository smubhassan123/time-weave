import { describe, expect, it } from 'vitest';

import { emptyDateForm, emptyDateParts } from '@/shared/authoring';
import { workspaceEditSchema } from '@/shared/model';
import type { Operation, WorkspaceEdit } from '@/shared/model';

import { participationRevisions, planEventEdit, withReplacedIds } from './event-edit';
import type { EventEditPlan, SavedEvent } from './event-edit';
import { formOfEvent, newEventForm, NEW_EVENT_FIELDS } from './event-form';
import type { EventForm } from './event-form';
import { moveParticipant, newParticipantDraft } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import { newEventRuleDraft } from './event-rules';
import type { EventRuleBody, EventRuleDraft } from './event-rules';
import {
  EVENT_ID,
  EVENT_RULE_ID,
  PARTICIPATION2_ID,
  PARTICIPATION_ID,
  PERSON_ID,
  SOURCE_ID,
  UHUD_ID,
  savedEvent,
} from './testing/events';

const NEW_ID = '00000000-0000-4000-8000-0000000000f2';
const NEW_RULE_ID = '00000000-0000-4000-8000-0000000000f3';
const NEW_PARTICIPATION_ID = '00000000-0000-4000-8000-0000000000f4';

const saved: SavedEvent = {
  eventId: EVENT_ID,
  kept: { summary: 'A siege of Medina.' },
  files: new Map(),
};
const created: SavedEvent = { eventId: EVENT_ID, kept: NEW_EVENT_FIELDS, files: new Map() };

const allocate = () => NEW_ID;

function editOf(plan: EventEditPlan): WorkspaceEdit {
  if (!plan.ok || plan.edit === null) {
    throw new Error('expected an edit');
  }
  // What the route does with it: parse it with the model's schema.
  return workspaceEditSchema.parse(plan.edit);
}
const opsOf = (plan: EventEditPlan): Operation[] => editOf(plan).operations;
const kinds = (plan: EventEditPlan) => opsOf(plan).map((op) => op.op);

const baseline = (): EventForm => formOfEvent(savedEvent());

const ruleOf = (id: string, body: EventRuleBody): EventRuleDraft => ({
  ...body,
  id,
  citations: [],
});

describe('creating an event', () => {
  const person = {
    ...newParticipantDraft(NEW_PARTICIPATION_ID, []),
    entityId: PERSON_ID,
    roleKey: 'commander',
  };
  const form = (): EventForm => ({
    ...newEventForm(),
    title: 'The Battle of the Trench',
    kind: 'duration',
    displayClass: 'period',
    participants: [person],
    rules: [
      ruleOf(NEW_RULE_ID, {
        kind: 'order',
        relation: 'after',
        otherId: UHUD_ID,
        mine: 'start',
        theirs: 'end',
        reversed: false,
      }),
    ],
  });

  it('is one create_event, then every participation and rule, so it is one transaction', () => {
    const plan = planEventEdit(form(), null, created, allocate);
    const edit = editOf(plan);
    expect(edit.summary).toBe('Created event “The Battle of the Trench”');
    expect(kinds(plan)).toEqual(['create_event', 'save_participation', 'save_rule']);
    const [create, participation, rule] = edit.operations;
    expect(create).toMatchObject({
      op: 'create_event',
      version: { eventId: EVENT_ID, kind: 'duration', displayClass: 'period', body: null },
      citations: [],
    });
    expect(create && 'slug' in create && create.slug).toMatch(/^the-battle-of-the-trench-/);
    expect(participation).toMatchObject({
      op: 'save_participation',
      participationId: NEW_PARTICIPATION_ID,
      version: { entityId: PERSON_ID, eventId: EVENT_ID, roleKey: 'commander' },
    });
    expect(rule).toMatchObject({
      op: 'save_rule',
      ruleId: NEW_RULE_ID,
      rule: { kind: 'endpoint_order', eventA: { eventId: UHUD_ID }, eventB: { eventId: EVENT_ID } },
    });
  });

  it('gives an Arabic-only title a slug from the id', () => {
    const edit = editOf(
      planEventEdit({ ...newEventForm(), title: 'الخندق' }, null, created, allocate),
    );
    expect(edit.operations[0] && 'slug' in edit.operations[0] && edit.operations[0].slug).toBe(
      `event-${EVENT_ID.slice(0, 8)}`,
    );
  });

  it('refuses a form that is not finished, with what is wrong', () => {
    const plan = planEventEdit(newEventForm(), null, created, allocate);
    expect(plan.ok).toBe(false);
    const unfinished = {
      ...form(),
      rules: [newEventRuleDraft('duration', NEW_RULE_ID)],
    };
    const refused = planEventEdit(unfinished, null, created, allocate);
    expect(!refused.ok && Object.keys(refused.errors.rules)).toEqual([NEW_RULE_ID]);
  });
});

describe('saving a saved event', () => {
  it('writes nothing when nothing changed', () => {
    expect(planEventEdit(baseline(), baseline(), saved, allocate)).toEqual({
      ok: true,
      edit: null,
    });
  });

  it('saves a new version of the event when its fields change, keeping what it leaves alone', () => {
    const plan = planEventEdit({ ...baseline(), title: 'The Trench' }, baseline(), saved, allocate);
    expect(kinds(plan)).toEqual(['save_event']);
    expect(opsOf(plan)[0]).toMatchObject({
      version: { title: 'The Trench', summary: 'A siege of Medina.', look: 'vellum' },
      citations: [{ sourceId: SOURCE_ID }],
    });
    expect(editOf(plan).summary).toBe('Edited event “The Trench”');
  });

  it('adds a participant, saves a changed one, and removes one', () => {
    const form = baseline();
    const [first, second] = form.participants;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participants');
    }
    const added = {
      ...newParticipantDraft(NEW_PARTICIPATION_ID, form.participants),
      entityId: PERSON_ID,
      roleKey: 'witness',
    };
    const plan = planEventEdit(
      { ...form, participants: [{ ...first, headline: 'Led the defence of Medina' }, added] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_participation',
        participationId: PARTICIPATION_ID,
        version: { headline: 'Led the defence of Medina', editorialOrder: 0 },
        citations: [{ sourceId: SOURCE_ID }],
      },
      {
        op: 'save_participation',
        participationId: NEW_PARTICIPATION_ID,
        version: { roleKey: 'witness', editorialOrder: 2 },
      },
      { op: 'remove_participation', participationId: PARTICIPATION2_ID },
    ]);
  });

  it('carries the old participation narrative, headline, order and sources onto the new id', () => {
    const narrative: ParticipantDraft['narrative'] = {
      schemaVersion: 1,
      doc: { type: 'doc', content: [{ type: 'paragraph' }] },
    };
    const form = baseline();
    const [first, second] = form.participants;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participants');
    }
    const withPart = { ...first, headline: 'Led the defence', narrative, editorialOrder: 7 };
    const plan = planEventEdit(
      { ...form, participants: [{ ...withPart, roleKey: 'died' }, second] },
      { ...form, participants: [withPart, second] },
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      { op: 'remove_participation', participationId: PARTICIPATION_ID },
      {
        op: 'save_participation',
        participationId: NEW_ID,
        version: {
          roleKey: 'died',
          headline: 'Led the defence',
          narrative,
          editorialOrder: 7,
        },
        citations: withPart.citations,
      },
    ]);
    expect(withPart.citations).toEqual([{ sourceId: SOURCE_ID }]);
  });

  it('turns a changed role into a new participation, and tells the form its new id', () => {
    const form = baseline();
    const [first, second] = form.participants;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participants');
    }
    const plan = planEventEdit(
      { ...form, participants: [{ ...first, roleKey: 'died', headline: 'Fell' }, second] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      { op: 'remove_participation', participationId: PARTICIPATION_ID },
      {
        op: 'save_participation',
        participationId: NEW_ID,
        version: { roleKey: 'died', headline: 'Fell', entityId: PERSON_ID },
        citations: [{ sourceId: SOURCE_ID }],
      },
    ]);
    const replaced = plan.ok && plan.edit !== null ? plan.replaced : {};
    expect(replaced).toEqual({ [PARTICIPATION_ID]: NEW_ID });
    // The saved form, and the one still on screen, carry the new id.
    const afterSave = withReplacedIds(
      { ...form, participants: [{ ...first, roleKey: 'died' }, second] },
      replaced,
    );
    expect(afterSave.participants.map((draft) => draft.id)).toEqual([NEW_ID, PARTICIPATION2_ID]);
  });

  it('saves a rule that changed under its own id, and no other', () => {
    const form = baseline();
    const [rule] = form.rules;
    if (rule?.kind !== 'order') {
      throw new Error('expected an order rule');
    }
    const plan = planEventEdit(
      { ...form, rules: [{ ...rule, relation: 'before' }] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_rule',
        ruleId: EVENT_RULE_ID,
        rule: { kind: 'endpoint_order', eventA: { eventId: EVENT_ID, endpoint: 'end' } },
        citations: [{ sourceId: SOURCE_ID }],
      },
    ]);
  });

  it('adds a rule, and removes one the author removed', () => {
    const form = baseline();
    const added = ruleOf(NEW_RULE_ID, {
      kind: 'duration',
      elapsed: { unit: 'days', min: '14', max: '30' },
    });
    expect(
      kinds(planEventEdit({ ...form, rules: [...form.rules, added] }, form, saved, allocate)),
    ).toEqual(['save_rule']);
    expect(opsOf(planEventEdit({ ...form, rules: [] }, form, saved, allocate))).toEqual([
      { op: 'remove_rule', ruleId: EVENT_RULE_ID },
    ]);
  });

  it('saves a date again when a moment becomes a lasting event, since it is stored another way', () => {
    const date = ruleOf(NEW_RULE_ID, {
      kind: 'date',
      endpoint: 'start',
      date: { ...emptyDateForm(), calendar: 'julian', from: { ...emptyDateParts(), year: '627' } },
    });
    const moment: EventForm = {
      ...baseline(),
      kind: 'momentary',
      displayClass: 'event',
      rules: [date],
    };
    const lasting: EventForm = { ...moment, kind: 'duration' };
    const plan = planEventEdit(lasting, moment, saved, allocate);
    expect(opsOf(plan)).toMatchObject([
      { op: 'save_event', version: { kind: 'duration' } },
      { op: 'save_rule', ruleId: NEW_RULE_ID, rule: { kind: 'endpoint_window' } },
    ]);
    const back = planEventEdit(moment, lasting, saved, allocate);
    expect(opsOf(back)).toMatchObject([
      { op: 'save_event', version: { kind: 'momentary' } },
      { op: 'save_rule', ruleId: NEW_RULE_ID, rule: { kind: 'occurrence_window' } },
    ]);
  });

  it('changing only the headline or account of a part saves only that part, and no rule or event', () => {
    const form = baseline();
    const [first, second] = form.participants;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participants');
    }
    const narrative: ParticipantDraft['narrative'] = {
      schemaVersion: 1,
      doc: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Led' }] }],
      },
    };
    const plan = planEventEdit(
      { ...form, participants: [{ ...first, narrative, headline: 'Led it' }, second] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_participation',
        participationId: PARTICIPATION_ID,
        version: { headline: 'Led it', narrative },
      },
    ]);
  });

  it('saves the sources of a part with the part, and no other part', () => {
    const form = baseline();
    const [first, second] = form.participants;
    if (first === undefined || second === undefined) {
      throw new Error('expected two participants');
    }
    const plan = planEventEdit(
      { ...form, participants: [first, { ...second, citations: [{ sourceId: SOURCE_ID }] }] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_participation',
        participationId: PARTICIPATION2_ID,
        citations: [{ sourceId: SOURCE_ID }],
      },
    ]);
  });

  it('gives only the rows whose place changed a new version when one moves down', () => {
    const form = baseline();
    const plan = planEventEdit(
      { ...form, participants: [...moveParticipant(form.participants, PARTICIPATION_ID, 'down')] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_participation',
        participationId: PARTICIPATION2_ID,
        version: { editorialOrder: 0 },
      },
      {
        op: 'save_participation',
        participationId: PARTICIPATION_ID,
        version: { editorialOrder: 1 },
      },
    ]);
  });

  it('saves a new version of the event when its look changes, with the sources it cites', () => {
    const form = baseline();
    const plan = planEventEdit({ ...form, look: 'night_stars' }, form, saved, allocate);
    expect(opsOf(plan)).toMatchObject([
      {
        op: 'save_event',
        version: { look: 'night_stars', summary: 'A siege of Medina.' },
        citations: [{ sourceId: SOURCE_ID }],
      },
    ]);
  });

  it('saves the event again when only the sources it cites change', () => {
    const form = baseline();
    const other = '00000000-0000-4000-8000-0000000000b2';
    expect(
      opsOf(
        planEventEdit(
          { ...form, citations: [{ sourceId: SOURCE_ID }, { sourceId: other }] },
          form,
          saved,
          allocate,
        ),
      ),
    ).toMatchObject([
      { op: 'save_event', citations: [{ sourceId: SOURCE_ID }, { sourceId: other }] },
    ]);
    expect(opsOf(planEventEdit({ ...form, citations: [] }, form, saved, allocate))).toMatchObject([
      { op: 'save_event', citations: [] },
    ]);
  });

  it('cites sources on a new event, and saves a rule again when its sources change', () => {
    const made = planEventEdit(
      {
        ...newEventForm(),
        title: 'The Trench',
        look: 'earth_dust',
        citations: [{ sourceId: SOURCE_ID }],
      },
      null,
      created,
      allocate,
    );
    expect(opsOf(made)[0]).toMatchObject({
      op: 'create_event',
      version: { look: 'earth_dust' },
      citations: [{ sourceId: SOURCE_ID }],
    });
    const form = baseline();
    const [rule] = form.rules;
    if (rule === undefined) {
      throw new Error('expected a rule');
    }
    const plan = planEventEdit(
      { ...form, rules: [{ ...rule, citations: [] }] },
      form,
      saved,
      allocate,
    );
    expect(opsOf(plan)).toMatchObject([{ op: 'save_rule', ruleId: EVENT_RULE_ID, citations: [] }]);
  });

  it('names the revision each participation was written at', () => {
    expect(
      participationRevisions([
        { type: 'participation', id: PARTICIPATION_ID, revision: 3, change: 'revised' },
        { type: 'event', id: EVENT_ID, revision: 5, change: 'revised' },
        { type: 'participation', id: NEW_ID, revision: 1, change: 'created' },
      ]),
    ).toEqual({ [PARTICIPATION_ID]: 3, [NEW_ID]: 1 });
  });

  it('sets readiness when it changes', () => {
    const form = baseline();
    expect(opsOf(planEventEdit({ ...form, readiness: 'ready' }, form, saved, allocate))).toEqual([
      { op: 'set_readiness', type: 'event', id: EVENT_ID, readiness: 'ready' },
    ]);
  });

  it('gathers everything it changes into the one edit', () => {
    const form = baseline();
    const plan = planEventEdit(
      { ...form, title: 'The Trench', rules: [], readiness: 'ready' },
      form,
      saved,
      allocate,
    );
    expect(kinds(plan)).toEqual(['save_event', 'remove_rule', 'set_readiness']);
  });
});

describe('the files attached to an event (FU-20)', () => {
  const MAP = '00000000-0000-4000-8000-0000000000a1';
  const PDF = '00000000-0000-4000-8000-0000000000a2';
  const attached = [
    { assetId: MAP, caption: 'The route', classification: 'map' as const, ordering: 0 },
    { assetId: PDF, caption: null, classification: null, ordering: 1 },
  ];
  const image = {
    type: 'image' as const,
    attrs: {
      assetId: MAP,
      caption: 'The route',
      classification: 'map' as const,
      width: 'column' as const,
    },
  };
  const story = (...content: unknown[]) =>
    ({
      schemaVersion: 1,
      doc: { type: 'doc', content: [{ type: 'paragraph' }, ...content] },
    }) as EventForm['body'];

  it('creates an event with its attachments in list order', () => {
    const plan = planEventEdit(
      { ...newEventForm(), title: 'Hijra', assets: attached },
      null,
      created,
      allocate,
    );
    expect(opsOf(plan)[0]).toMatchObject({ op: 'create_event', assets: attached });
  });

  it('attaches a file the author added, and states every attachment in the edit', () => {
    const form = { ...baseline(), assets: attached };
    const [op] = opsOf(planEventEdit(form, baseline(), saved, allocate));
    expect(op).toMatchObject({ op: 'save_event', assets: attached });
  });

  it('keeps the file in the list when the author removes its image from the story', () => {
    const before = { ...baseline(), body: story(image), assets: attached };
    const after = { ...before, body: story() };
    const plan = planEventEdit(after, before, saved, allocate);
    const [op] = opsOf(plan);
    // The story changes; the attachments are exactly as they were.
    expect(op).toMatchObject({ op: 'save_event', assets: attached });
    expect(JSON.stringify(op)).not.toContain('"type":"image"');
  });

  it('detaches a file only when the author removes it from the list', () => {
    const before = { ...baseline(), assets: attached };
    const after = { ...before, assets: [{ ...attached[1], ordering: 0 }] };
    const [op] = opsOf(planEventEdit(after as EventForm, before, saved, allocate));
    expect(op).toMatchObject({ op: 'save_event', assets: [{ assetId: PDF, ordering: 0 }] });
  });

  it('writes no edit when only the list order was already as saved', () => {
    const form = { ...baseline(), assets: attached };
    expect(planEventEdit(form, form, saved, allocate)).toEqual({ ok: true, edit: null });
  });

  it('turns a blank caption into none', () => {
    const form = { ...baseline(), assets: [{ ...attached[0], caption: '  ' }] } as EventForm;
    const [op] = opsOf(planEventEdit(form, baseline(), saved, allocate));
    expect(op).toMatchObject({ assets: [{ assetId: MAP, caption: null }] });
  });
});
