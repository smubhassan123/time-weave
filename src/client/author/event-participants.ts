import type { AuthoredParticipation, ParticipationVersion } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.event.editor.who;

/** The longest headline, as the model counts it: characters, not UTF-16 units. */
const HEADLINE_LENGTH = 200;

/**
 * One row of "Who was there" (plan 2.4), as the author fills it in. The narrative, the sources,
 * and the order among participants are not edited here (the narrative is M27's); a row keeps what
 * was saved so a save writes them back unchanged.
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
  readonly sourceIds: readonly string[];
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
    sourceIds: [],
  };
}

export function participantDraftOf({
  participationId,
  version,
  sourceIds,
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
    sourceIds,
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
