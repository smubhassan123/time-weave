import { compareText } from '@/shared/helpers';
import { roleWording } from '@/shared/model';
import type { EventVersion, RoleOption, SimilarEntityCandidate } from '@/shared/model';

import type { EventForm } from './event-form';
import type { ParticipantDraft } from './event-participants';

/** One part of the event, as a reader sees it: the role, the headline, and the account. */
export interface PreviewPart {
  readonly participationId: string;
  readonly roleLabel: string;
  readonly headline: string | null;
  readonly narrative: ParticipantDraft['narrative'];
}

/** Someone else in the event: a name, a role, and a headline, as the cast shows them. */
export interface PreviewOther {
  readonly participationId: string;
  readonly entityId: string;
  readonly name: string;
  readonly roleLabel: string;
  readonly headline: string | null;
}

/**
 * The event as a reader would see it opened as one of its participants (plan 2.9, "Perspective
 * view"): that entity's parts first, led by each role, headline, and account in the author's
 * order; then what every reader sees, the same whoever the page is read as; then the others.
 */
export interface PerspectivePreview {
  readonly entityId: string;
  readonly name: string;
  readonly parts: readonly PreviewPart[];
  readonly title: string;
  readonly titleAr: string | null;
  readonly summary: string | null;
  readonly body: EventVersion['body'];
  readonly others: readonly PreviewOther[];
}

/** What the preview reads from outside the form. */
export interface PreviewWorld {
  readonly people: readonly SimilarEntityCandidate[];
  readonly roles: readonly RoleOption[];
  /** The summary of the saved event: the editor leaves it as it is. */
  readonly summary: string | null;
}

/** The author's own wording for a role, else the role's name, as the public page words it. */
function roleLabelOf(draft: ParticipantDraft, roles: readonly RoleOption[]): string {
  return roleWording(
    draft.roleLabel,
    roles.find((role) => role.key === draft.roleKey),
    draft.roleKey,
  );
}

const headlineOf = (draft: ParticipantDraft): string | null => {
  const headline = draft.headline.trim();
  return headline === '' ? null : headline;
};

/** The author's order: by the number kept with each participation, then by id for a tie. */
const inOrder = (rows: readonly ParticipantDraft[]): ParticipantDraft[] =>
  [...rows].sort((a, b) => a.editorialOrder - b.editorialOrder || compareText(a.id, b.id));

/**
 * The perspective view of the draft for one entity. Every part the entity has in the event
 * leads, so someone with two roles shows both, in the author's order; the others follow in the
 * same order. The title, summary, and story do not depend on who the page is read as.
 */
export function previewAs(
  form: EventForm,
  entityId: string,
  world: PreviewWorld,
): PerspectivePreview {
  const name = (id: string): string =>
    world.people.find((person) => person.id === id)?.displayName ?? '';
  const rows = inOrder(form.participants.filter((row) => row.entityId !== ''));
  const titleAr = form.titleAr.trim();
  return {
    entityId,
    name: name(entityId),
    parts: rows
      .filter((row) => row.entityId === entityId)
      .map((row) => ({
        participationId: row.id,
        roleLabel: roleLabelOf(row, world.roles),
        headline: headlineOf(row),
        narrative: row.narrative,
      })),
    title: form.title.trim(),
    titleAr: titleAr === '' ? null : titleAr,
    summary: world.summary,
    body: form.body,
    others: rows
      .filter((row) => row.entityId !== entityId)
      .map((row) => ({
        participationId: row.id,
        entityId: row.entityId,
        name: name(row.entityId),
        roleLabel: roleLabelOf(row, world.roles),
        headline: headlineOf(row),
      })),
  };
}
