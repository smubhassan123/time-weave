import { CENTRAL_FIGURE_ROLE } from '@/shared/conventions';
import type {
  AuthoredParticipation,
  Citation,
  ParticipationVersion,
  RoleOption,
} from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.event.editor.who;

/** The longest headline, as the model counts it: characters, not UTF-16 units. */
const HEADLINE_LENGTH = 200;

/**
 * One row of "Who was there" (plan 2.4), as the author fills it in: who, in what role, the
 * headline, the account of their part (the narrative, written in the rich-text editor), the
 * sources for it, and the place among the participants.
 */
export interface ParticipantDraft {
  /** The participation's id; a new row has one allocated before it is saved. */
  readonly id: string;
  /** Empty until the author chooses who. */
  readonly entityId: string;
  readonly roleKey: string;
  /** The author's own wording for the role; empty to show the role's name. */
  readonly roleLabel: string;
  readonly headline: string;
  readonly impliedRulesEnabled: boolean;
  readonly narrative: ParticipationVersion['narrative'];
  readonly editorialOrder: number;
  readonly citations: readonly Citation[];
}

/** The role a new row starts with: the plainest way to have been there. */
export const DEFAULT_ROLE_KEY = 'participant';

export function newParticipantDraft(
  id: string,
  others: readonly ParticipantDraft[],
): ParticipantDraft {
  return {
    id,
    entityId: '',
    roleKey: DEFAULT_ROLE_KEY,
    roleLabel: '',
    headline: '',
    impliedRulesEnabled: true,
    narrative: null,
    editorialOrder: Math.max(-1, ...others.map((other) => other.editorialOrder)) + 1,
    citations: [],
  };
}

/**
 * A first row for a person the author opened a new event from: who is known, and the role is
 * left for the author to pick (the part might be anything, the central figure most often).
 */
export function participantWithoutRole(id: string, entityId: string): ParticipantDraft {
  return { ...newParticipantDraft(id, []), entityId, roleKey: '' };
}

/**
 * The roles a row's picker offers: central figure first, since an event about one person is the
 * one most often added, then the rest as listed. An archived role is offered only to the row
 * that has it, and a row with no role yet starts on "Choose a role…".
 */
export function roleChoices(
  roles: readonly RoleOption[],
  current: string,
): { value: string; label: string }[] {
  const offered = roles.filter((role) => !role.archived || role.key === current);
  const central = offered.filter((role) => role.key === CENTRAL_FIGURE_ROLE);
  const others = offered.filter((role) => role.key !== CENTRAL_FIGURE_ROLE);
  return [
    ...(current === '' ? [{ value: '', label: text.roleChoose }] : []),
    ...[...central, ...others].map((role) => ({ value: role.key, label: role.label })),
  ];
}

export function participantDraftOf({
  participationId,
  version,
  citations,
}: AuthoredParticipation): ParticipantDraft {
  return {
    id: participationId,
    entityId: version.entityId,
    roleKey: version.roleKey,
    roleLabel: version.roleLabel ?? '',
    headline: version.headline ?? '',
    impliedRulesEnabled: version.impliedRulesEnabled,
    narrative: version.narrative,
    editorialOrder: version.editorialOrder,
    citations,
  };
}

/** The version a row stands for. A blank headline or role wording is none. */
export function participationVersionOf(
  draft: ParticipantDraft,
  eventId: string,
): ParticipationVersion {
  const roleLabel = draft.roleLabel.trim();
  const headline = draft.headline.trim();
  return {
    entityId: draft.entityId,
    eventId,
    roleKey: draft.roleKey,
    roleLabel: roleLabel === '' ? null : roleLabel,
    headline: headline === '' ? null : headline,
    narrative: draft.narrative,
    editorialOrder: draft.editorialOrder,
    impliedRulesEnabled: draft.impliedRulesEnabled,
  };
}

/**
 * The rows with the account of each as the author last left it, where that is newer than the
 * saved one (a working copy, plan 7.9).
 */
export function withNarrativeDrafts(
  rows: readonly ParticipantDraft[],
  saved: readonly AuthoredParticipation[],
): ParticipantDraft[] {
  const drafts = new Map(saved.map((part) => [part.participationId, part.narrativeDraft]));
  return rows.map((row) => {
    const draft = drafts.get(row.id);
    return draft === undefined || draft === null
      ? row
      : { ...row, narrative: { schemaVersion: draft.schemaVersion, doc: draft.doc } };
  });
}

/**
 * The rows with one moved a place up or down (W6t: "Move up", "Move down"). The order is stored
 * as the position, so the two that swap trade their numbers, and only those two change. Where the
 * numbers are not distinct and rising (a tie, or rows entered before the order was kept) every
 * row is given its position instead, so the order shown is the order stored.
 */
export function moveParticipant(
  rows: readonly ParticipantDraft[],
  id: string,
  direction: 'up' | 'down',
): readonly ParticipantDraft[] {
  const from = rows.findIndex((row) => row.id === id);
  const to = direction === 'up' ? from - 1 : from + 1;
  const moved = rows[from];
  const other = rows[to];
  if (moved === undefined || other === undefined) {
    return rows;
  }
  const rising = rows.every((row, index) => {
    const before = rows[index - 1];
    return before === undefined || before.editorialOrder < row.editorialOrder;
  });
  const next = rows.map((row, index) => (index === from ? other : index === to ? moved : row));
  return rising
    ? next.map((row) =>
        row === moved
          ? { ...row, editorialOrder: other.editorialOrder }
          : row === other
            ? { ...row, editorialOrder: moved.editorialOrder }
            : row,
      )
    : next.map((row, index) => ({ ...row, editorialOrder: index }));
}

/** What is wrong with each row, by row id. An entity cannot have one role twice in an event. */
export function validateParticipants(
  participants: readonly ParticipantDraft[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  for (const draft of participants) {
    if (draft.entityId === '') {
      errors[draft.id] = text.errors.entity;
    } else if (draft.roleKey === '') {
      errors[draft.id] = text.errors.role;
    } else if (Array.from(draft.headline.trim()).length > HEADLINE_LENGTH) {
      errors[draft.id] = text.errors.headline;
    } else if (seen.has(`${draft.entityId}:${draft.roleKey}`)) {
      errors[draft.id] = text.errors.duplicate;
    }
    seen.add(`${draft.entityId}:${draft.roleKey}`);
  }
  return errors;
}
