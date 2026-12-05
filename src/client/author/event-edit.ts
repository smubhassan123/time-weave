import { slugOf } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import type { AssetSummary, ChangedRecord, Operation, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import { eventVersionOfForm, hasErrors, sameEventForm, validateEventForm } from './event-form';
import type { EventForm, EventFormErrors, KeptEventFields } from './event-form';
import { attachmentsOf } from './event-media';
import { participationVersionOf } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import { ruleOfDraft } from './event-rules';
import type { EventRuleContext, EventRuleDraft } from './event-rules';

const text = strings.author.event.editor.summaries;

/** What the editor knows about the event it is editing, beyond the form. */
export interface SavedEvent {
  readonly eventId: string;
  /** What this editor leaves as it is. */
  readonly kept: KeptEventFields;
  /** What the editor knows of every file it can show: attached, in the story, or just made. */
  readonly files: ReadonlyMap<string, AssetSummary>;
}

export type EventEditPlan =
  | {
      readonly ok: true;
      readonly edit: WorkspaceEdit;
      /**
       * The new id of each participation whose role changed, by its old id. A role is part of a
       * participation's identity, so the new role is a new participation (ADR 0002).
       */
      readonly replaced: Readonly<Record<string, string>>;
    }
  /** Nothing changed since the last save. */
  | { readonly ok: true; readonly edit: null }
  | { readonly ok: false; readonly errors: EventFormErrors };

const summaryOf = (form: EventForm, verb: string): string =>
  fillTemplate(verb, { title: form.title.trim() });

/** The operation that saves a rule of an event (the caller has checked that the draft is a rule). */
export function ruleOperation(draft: EventRuleDraft, ctx: EventRuleContext): Operation {
  const result = ruleOfDraft(draft, ctx);
  if (!result.ok) {
    // `validateEventForm` has already refused a draft that is not a rule.
    throw new Error(`Rule ${draft.id} is not valid: ${result.message}`);
  }
  return { op: 'save_rule', ruleId: draft.id, rule: result.rule, sourceIds: [...draft.sourceIds] };
}

export const participationOperation = (draft: ParticipantDraft, eventId: string): Operation => ({
  op: 'save_participation',
  participationId: draft.id,
  version: participationVersionOf(draft, eventId),
  sourceIds: [...draft.sourceIds],
});

/**
 * The edit that creates the event with its participants and every rule on it, in one
 * transaction. A new event is a draft; the author marks it ready once it is saved.
 */
function createEdit(form: EventForm, eventId: string, kept: KeptEventFields): WorkspaceEdit {
  return {
    summary: summaryOf(form, text.created),
    operations: [
      {
        op: 'create_event',
        slug: slugOf(form.title, eventId, 'event'),
        version: eventVersionOfForm(form, eventId, kept),
        sourceIds: [...form.sourceIds],
        ...(form.assets.length === 0 ? {} : { assets: attachmentsOf(form.assets) }),
      },
      ...form.participants.map((draft) => participationOperation(draft, eventId)),
      ...form.rules.map((draft) => ruleOperation(draft, { eventId, kind: form.kind })),
    ],
  };
}

function participantOperations(
  form: EventForm,
  baseline: EventForm,
  eventId: string,
  allocateId: () => string,
): { operations: Operation[]; replaced: Record<string, string> } {
  const operations: Operation[] = [];
  const replaced: Record<string, string> = {};
  const before = new Map(baseline.participants.map((draft) => [draft.id, draft]));
  for (const draft of form.participants) {
    const was = before.get(draft.id);
    if (was === undefined) {
      operations.push(participationOperation(draft, eventId));
    } else if (was.roleKey !== draft.roleKey) {
      // The new role is a new participation with everything the old one had.
      const id = allocateId();
      replaced[draft.id] = id;
      operations.push(
        { op: 'remove_participation', participationId: draft.id },
        participationOperation({ ...draft, id }, eventId),
      );
    } else if (JSON.stringify(was) !== JSON.stringify(draft)) {
      operations.push(participationOperation(draft, eventId));
    }
  }
  const kept = new Set(form.participants.map((draft) => draft.id));
  for (const draft of baseline.participants) {
    if (!kept.has(draft.id)) {
      operations.push({ op: 'remove_participation', participationId: draft.id });
    }
  }
  return { operations, replaced };
}

/**
 * The stored rule of each draft and the sources it cites, to tell a rule that changed from one
 * that only reads the same.
 */
function ruleOf(draft: EventRuleDraft, eventId: string, form: EventForm): string {
  return JSON.stringify([ruleOfDraft(draft, { eventId, kind: form.kind }), draft.sourceIds]);
}

function ruleOperations(form: EventForm, baseline: EventForm, eventId: string): Operation[] {
  const operations: Operation[] = [];
  const before = new Map(baseline.rules.map((draft) => [draft.id, draft]));
  for (const draft of form.rules) {
    const was = before.get(draft.id);
    // Compared as stored: a lasting event turned into a moment re-saves its dates, whose
    // stored shape depends on the kind, though the drafts read the same.
    if (was === undefined || ruleOf(draft, eventId, form) !== ruleOf(was, eventId, baseline)) {
      operations.push(ruleOperation(draft, { eventId, kind: form.kind }));
    }
  }
  const kept = new Set(form.rules.map((draft) => draft.id));
  for (const draft of baseline.rules) {
    if (!kept.has(draft.id)) {
      operations.push({ op: 'remove_rule', ruleId: draft.id });
    }
  }
  return operations;
}

/**
 * The edit that brings a saved event to the form: its new version when the fields or the sources changed, the
 * participants that were added, changed, or removed, a new revision of each rule that changed
 * (the same rule id), the rules that are new or removed, and its readiness.
 */
function saveEdit(
  form: EventForm,
  baseline: EventForm,
  saved: SavedEvent,
  allocateId: () => string,
): EventEditPlan {
  const { eventId, kept } = saved;
  const operations: Operation[] = [];
  const version = eventVersionOfForm(form, eventId, kept);
  // The attachments are always stated, so what the edit saves is exactly what the list shows.
  const assets = attachmentsOf(form.assets);
  if (
    JSON.stringify([version, form.sourceIds, assets]) !==
    JSON.stringify([
      eventVersionOfForm(baseline, eventId, kept),
      baseline.sourceIds,
      attachmentsOf(baseline.assets),
    ])
  ) {
    operations.push({ op: 'save_event', version, sourceIds: [...form.sourceIds], assets });
  }
  const participants = participantOperations(form, baseline, eventId, allocateId);
  operations.push(...participants.operations, ...ruleOperations(form, baseline, eventId));
  if (form.readiness !== baseline.readiness) {
    operations.push({ op: 'set_readiness', type: 'event', id: eventId, readiness: form.readiness });
  }
  if (operations.length === 0) {
    return { ok: true, edit: null };
  }
  return {
    ok: true,
    edit: { summary: summaryOf(form, text.edited), operations },
    replaced: participants.replaced,
  };
}

/**
 * Checks the form and builds the one workspace edit that saves it (plan 7.1, 7.3). `baseline` is
 * the form as last saved, or `null` for a new event, which has no kept fields and no sources.
 * `allocateId` gives the id of a participation that a change of role makes new.
 */
export function planEventEdit(
  form: EventForm,
  baseline: EventForm | null,
  saved: SavedEvent,
  allocateId: () => string,
): EventEditPlan {
  const errors = validateEventForm(form, saved.eventId, saved.files);
  if (hasErrors(errors)) {
    return { ok: false, errors };
  }
  if (baseline === null) {
    return { ok: true, edit: createEdit(form, saved.eventId, saved.kept), replaced: {} };
  }
  return sameEventForm(form, baseline)
    ? { ok: true, edit: null }
    : saveEdit(form, baseline, saved, allocateId);
}

/** The form with each participation that got a new id under it, so the next save finds it. */
export function withReplacedIds(
  form: EventForm,
  replaced: Readonly<Record<string, string>>,
): EventForm {
  return {
    ...form,
    participants: form.participants.map((draft) => ({
      ...draft,
      id: replaced[draft.id] ?? draft.id,
    })),
  };
}

/** The revision each participation was written at by an edit: where its working copy starts from. */
export function participationRevisions(records: readonly ChangedRecord[]): Record<string, number> {
  return Object.fromEntries(
    records.filter((record) => record.type === 'participation').map((r) => [r.id, r.revision]),
  );
}
