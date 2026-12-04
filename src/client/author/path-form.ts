import { moveItem } from '@/client/helpers/move-item';
import { slugError } from '@/shared/authoring';
import type {
  Endpoint,
  PathEditorData,
  PathNoteField,
  ReadingPathItem,
  ReadingPathVersion,
  Readiness,
} from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.path.editor;

/**
 * One step of the path as the author arranges it. `itemId` is the step's own id, kept when the
 * step moves, so a reader's saved place in the path survives reordering. A null `endpoint` is the
 * whole event; `start` and `end` are the birth or founding and the death or end of a lifespan
 * event. A null `perspectiveEntityId` leaves the step to the path's.
 */
export interface StepDraft {
  readonly itemId: string;
  readonly eventId: string;
  readonly endpoint: Endpoint | null;
  readonly perspectiveEntityId: string | null;
  /** The path note (plan 7.9), written in the rich-text editor. */
  readonly note: PathNoteField | null;
}

/** The reading-path editor's form (W15): strings and flags, no model objects but the note. */
export interface PathForm {
  readonly title: string;
  /** Typed once, when the path is created (empty makes one from the title); a saved one's own. */
  readonly slug: string;
  readonly summary: string;
  /** Whose eyes the whole path is read through, or `null` for no one in particular. */
  readonly perspectiveEntityId: string | null;
  readonly readiness: Readiness;
  /** In reading order. */
  readonly steps: readonly StepDraft[];
}

export interface PathFormErrors {
  readonly title?: string;
  readonly slug?: string;
}

export const hasPathErrors = (errors: PathFormErrors): boolean =>
  errors.title !== undefined || errors.slug !== undefined;

/** A new path: empty, and a draft. */
export function newPathForm(): PathForm {
  return {
    title: '',
    slug: '',
    summary: '',
    perspectiveEntityId: null,
    readiness: 'draft',
    steps: [],
  };
}

/** The form of a stored path, its steps in reading order. */
export function formOfPath(data: PathEditorData): PathForm {
  const { version } = data;
  return {
    title: version.title,
    slug: data.slug,
    summary: version.summary ?? '',
    perspectiveEntityId: version.perspectiveEntityId,
    readiness: data.readiness,
    steps: [...data.steps]
      .sort((a, b) => a.item.position - b.item.position)
      .map(({ item }) => ({
        itemId: item.itemId,
        eventId: item.eventId,
        endpoint: item.endpoint,
        perspectiveEntityId: item.perspectiveEntityId,
        note: item.narrative,
      })),
  };
}

/** The form with each step's note as the author last left it, where that is newer than the saved one. */
export function withNoteDrafts(form: PathForm, data: PathEditorData): PathForm {
  const drafts = new Map(
    data.steps.flatMap(({ item, noteDraft }) =>
      noteDraft === null
        ? []
        : [[item.itemId, { schemaVersion: noteDraft.schemaVersion, doc: noteDraft.doc }] as const],
    ),
  );
  return {
    ...form,
    steps: form.steps.map((step) => {
      const note = drafts.get(step.itemId);
      return note === undefined ? step : { ...step, note };
    }),
  };
}

export const samePathForm = (a: PathForm, b: PathForm): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** What is wrong with the form; a saved path keeps the slug it has, so only a new one is checked for it. */
export function validatePathForm(form: PathForm, isNew: boolean): PathFormErrors {
  const slug = isNew ? slugError(form.slug) : undefined;
  return {
    ...(form.title.trim() === '' ? { title: text.errors.title } : {}),
    ...(slug === undefined ? {} : { slug }),
  };
}

/** The stored version of the form. A blank summary is none. */
export function versionOfPathForm(form: PathForm): ReadingPathVersion {
  const summary = form.summary.trim();
  return {
    title: form.title.trim(),
    summary: summary === '' ? null : summary,
    perspectiveEntityId: form.perspectiveEntityId,
  };
}

/** The stored steps of the form: positions 0 to n-1 in the order shown, and each step keeps its id. */
export function itemsOfPathForm(form: PathForm): ReadingPathItem[] {
  return form.steps.map((step, position) => ({
    itemId: step.itemId,
    position,
    eventId: step.eventId,
    endpoint: step.endpoint,
    narrative: step.note,
    perspectiveEntityId: step.perspectiveEntityId,
  }));
}

// Arranging the steps -----------------------------------------------------------------------------

/** Moves a step one place up or down; the same steps (and ids) in another order. */
export function moveStep(
  steps: readonly StepDraft[],
  itemId: string,
  direction: 'up' | 'down',
): readonly StepDraft[] {
  const from = steps.findIndex((step) => step.itemId === itemId);
  return moveStepTo(steps, itemId, direction === 'up' ? from - 1 : from + 1);
}

/** Moves a step to a place in the list (dragging it there); out of range leaves the order as it is. */
export function moveStepTo(
  steps: readonly StepDraft[],
  itemId: string,
  to: number,
): readonly StepDraft[] {
  return moveItem(
    steps,
    steps.findIndex((step) => step.itemId === itemId),
    to,
  );
}

export const removeStep = (steps: readonly StepDraft[], itemId: string): readonly StepDraft[] =>
  steps.filter((step) => step.itemId !== itemId);

/** A new step at the end of the path: the whole event, or one end of a lifespan, with no note. */
export function newStep(itemId: string, eventId: string, endpoint: Endpoint | null): StepDraft {
  return { itemId, eventId, endpoint, perspectiveEntityId: null, note: null };
}

/** Whether the path already has a step for this event or endpoint (it is offered once). */
export const hasStep = (
  steps: readonly StepDraft[],
  eventId: string,
  endpoint: Endpoint | null,
): boolean => steps.some((step) => step.eventId === eventId && step.endpoint === endpoint);

/**
 * The form as last saved, with the notes the author has written since: what leaving the page
 * writes. Anything else the author changed stays unsaved, and a step that is not saved yet is
 * left out, since it has nowhere to keep a note.
 */
export function withUnsavedNotes(baseline: PathForm, form: PathForm): PathForm {
  const notes = new Map(form.steps.map((step) => [step.itemId, step.note]));
  return {
    ...baseline,
    steps: baseline.steps.map((step) => ({ ...step, note: notes.get(step.itemId) ?? step.note })),
  };
}
