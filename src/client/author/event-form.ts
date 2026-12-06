import { containsArabicScript, pageLookOf, pageLooks } from '@/shared/conventions';
import { displayClassSchema } from '@/shared/model';
import type {
  AssetSummary,
  Citation,
  DisplayClass,
  EventAsset,
  EventEditorData,
  EventKind,
  EventVersion,
  Readiness,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { lookImageOf } from './event-media';
import {
  newParticipantDraft,
  participantDraftOf,
  validateParticipants,
  withNarrativeDrafts,
} from './event-participants';
import type { ParticipantDraft } from './event-participants';
import { draftOfRule, ruleOfDraft } from './event-rules';
import type { EventRuleDraft } from './event-rules';

const text = strings.author.event.editor.what;

/** What "show it as" offers: every way to show an event but a lifespan, which only entities have. */
export const SHOWN_AS = displayClassSchema.options.filter(
  (displayClass) => displayClass !== 'lifespan',
);

/**
 * The event editor's form (W6t sections 1 to 3), as the author fills it in: strings and flags,
 * no model objects. `event-edit.ts` turns it into a workspace edit.
 */
export interface EventForm {
  readonly title: string;
  readonly titleAr: string;
  readonly kind: EventKind;
  readonly displayClass: DisplayClass;
  /** A place's id, or empty for none. */
  readonly placeId: string;
  /** The page look (W6t section 6): a key from the conventions' page looks. */
  readonly look: string;
  readonly readiness: Readiness;
  /** The sources the event as a whole cites (W6t section 7). */
  readonly citations: readonly Citation[];
  readonly rules: readonly EventRuleDraft[];
  readonly participants: readonly ParticipantDraft[];
  /** The story (M27): written in the rich-text editor, which reports each text it can save. */
  readonly body: EventVersion['body'];
  /** The files attached to the event (W6t section 5), in list order. */
  readonly assets: readonly EventAsset[];
}

/**
 * What "The look of its page" offers: the conventions' looks, and a stored look the conventions
 * do not name (shown by its key, so saving never changes it unasked).
 */
export function lookOptions(current: string): { value: string; label: string }[] {
  const known = Object.entries(pageLooks).map(([value, { label }]) => ({ value, label }));
  return pageLookOf(current) === null ? [...known, { value: current, label: current }] : known;
}

/** A new event: empty, a draft, a moment. */
export function newEventForm(): EventForm {
  return {
    title: '',
    titleAr: '',
    kind: 'momentary',
    displayClass: 'event',
    placeId: '',
    look: 'default',
    readiness: 'draft',
    citations: [],
    rules: [],
    participants: [],
    body: null,
    assets: [],
  };
}

/**
 * A new event that starts with an entity as its first participant, in the role a new row gets,
 * when that entity is one the author can choose; an id that is not one is ignored.
 */
export function newEventFormWith(
  entityId: string | null,
  entities: readonly { readonly id: string }[],
  participationId: string,
): EventForm {
  const form = newEventForm();
  return entityId !== null && entities.some((entity) => entity.id === entityId)
    ? { ...form, participants: [{ ...newParticipantDraft(participationId, []), entityId }] }
    : form;
}

/** The form of a stored event. */
export function formOfEvent(data: EventEditorData): EventForm {
  const { version } = data;
  const ctx = { eventId: data.id, kind: version.kind };
  return {
    title: version.title,
    titleAr: version.titleAr ?? '',
    kind: version.kind,
    displayClass: version.displayClass,
    placeId: version.placeId ?? '',
    look: version.look,
    readiness: data.readiness,
    citations: data.citations,
    rules: data.rules.map((rule) => draftOfRule(rule, ctx)),
    participants: data.participations.map(participantDraftOf),
    body: version.body,
    assets: data.assets,
  };
}

/**
 * The form with the story and each participant's account as the author last left them, where
 * that is newer than the saved one.
 */
export function withDrafts(form: EventForm, data: EventEditorData): EventForm {
  const draft = data.bodyDraft;
  const withStory =
    draft === null
      ? form
      : { ...form, body: { schemaVersion: draft.schemaVersion, doc: draft.doc } };
  return {
    ...withStory,
    participants: withNarrativeDrafts(withStory.participants, data.participations),
  };
}

/** The fields of the event that this editor leaves as they are: the summary (M26). */
export interface KeptEventFields {
  readonly summary: EventVersion['summary'];
}

export const NEW_EVENT_FIELDS: KeptEventFields = { summary: null };

/** A moment is always shown as an event; a lasting event as the author chose. */
export function eventVersionOfForm(
  form: EventForm,
  eventId: string,
  kept: KeptEventFields,
): EventVersion {
  const titleAr = form.titleAr.trim();
  return {
    eventId,
    title: form.title.trim(),
    titleAr: titleAr === '' ? null : titleAr,
    summary: kept.summary,
    body: form.body,
    kind: form.kind,
    displayClass: form.kind === 'momentary' ? 'event' : form.displayClass,
    placeId: form.placeId === '' ? null : form.placeId,
    look: form.look,
  };
}

export interface EventFormErrors {
  readonly title?: string;
  readonly titleAr?: string;
  readonly look?: string;
  /** By rule id. */
  readonly rules: Readonly<Record<string, string>>;
  /** By participation id. */
  readonly participants: Readonly<Record<string, string>>;
}

export function hasErrors(errors: EventFormErrors): boolean {
  return (
    errors.title !== undefined ||
    errors.titleAr !== undefined ||
    errors.look !== undefined ||
    Object.keys(errors.rules).length > 0 ||
    Object.keys(errors.participants).length > 0
  );
}

/** Everything that stops a save, in words the author can act on. */
export function validateEventForm(
  form: EventForm,
  eventId: string,
  files: ReadonlyMap<string, AssetSummary>,
): EventFormErrors {
  const rules: Record<string, string> = {};
  for (const draft of form.rules) {
    const result = ruleOfDraft(draft, { eventId, kind: form.kind });
    if (!result.ok) {
      rules[draft.id] = result.message;
    }
  }
  const titleAr = form.titleAr.trim();
  return {
    ...(form.title.trim() === '' ? { title: text.errors.title } : {}),
    ...(titleAr !== '' && !containsArabicScript(titleAr) ? { titleAr: text.errors.titleAr } : {}),
    // The look from an image needs an image to draw.
    ...(form.look === 'event_image' && lookImageOf(form.assets, files) === null
      ? { look: strings.author.event.editor.look.needsImage }
      : {}),
    rules,
    participants: validateParticipants(form.participants),
  };
}

/** True when two forms say the same thing: the same fields, in the order the editor writes them. */
export function sameEventForm(a: EventForm, b: EventForm): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
