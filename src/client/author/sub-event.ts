import { splitAccount } from '@/shared/editor';
import type { TextRange } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

import { slugOf } from './entity-edit';
import { participationOperation, ruleOperation } from './event-edit';
import type { EventForm } from './event-form';
import { participationVersionOf } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import type { EventRuleDraft } from './event-rules';

const text = strings.author.event.editor.who.subEvent;

/** What the author asked for: a part of the event, given its own event. */
export interface SubEventRequest {
  /** The participation whose account moves. */
  readonly participationId: string;
  readonly title: string;
  /** The selected text to move instead of the whole account; `null` moves all of it. */
  readonly range: TextRange | null;
}

/** The ids of what is made, allocated by the caller so the plan stays a pure function. */
export interface SubEventIds {
  readonly eventId: string;
  readonly participationId: string;
  readonly ruleId: string;
}

export type SubEventPlan =
  | {
      readonly ok: true;
      readonly edit: WorkspaceEdit;
      /** The account the part keeps in the event it is still in; `null` when nothing is left. */
      readonly kept: ParticipantDraft['narrative'];
    }
  | { readonly ok: false; readonly message: string };

const fail = (message: string): SubEventPlan => ({ ok: false, message });

/**
 * "Make a sub-event" (plan 7.1, "Splitting a part into its own event"): a new event for a part
 * of a saved event, in one edit. It makes the event (a moment, shown as an event, with the
 * default look), the same person in the same role in it with the account that was moved and the
 * sources of the part, and the rule that keeps it inside the event it came from. The part in the
 * original keeps its role and headline, and what is left of its account. A part has no date of
 * its own; the sub-event has, once the author gives it one, and the engine checks that it fits
 * inside (plan 14.1, "Sub-event split").
 */
export function planSubEvent(
  form: EventForm,
  parentId: string,
  request: SubEventRequest,
  ids: SubEventIds,
): SubEventPlan {
  const title = request.title.trim();
  if (title === '') {
    return fail(text.errors.title);
  }
  const part = form.participants.find((row) => row.id === request.participationId);
  if (part === undefined || part.narrative === null) {
    return fail(text.errors.nothing);
  }
  const split = splitAccount(part.narrative, request.range);
  if (!split.ok) {
    return fail(text.errors[split.reason]);
  }
  const inside: EventRuleDraft = {
    kind: 'order',
    relation: 'inside',
    otherId: parentId,
    mine: 'start',
    theirs: 'end',
    id: ids.ruleId,
    sourceIds: [],
  };
  return {
    ok: true,
    kept: split.kept,
    edit: {
      summary: fillTemplate(text.summary, {
        title,
        event: form.title.trim() === '' ? text.thisEvent : form.title.trim(),
      }),
      operations: [
        {
          op: 'create_event',
          slug: slugOf(title, ids.eventId, 'event'),
          version: {
            eventId: ids.eventId,
            title,
            titleAr: null,
            summary: null,
            body: null,
            kind: 'momentary',
            displayClass: 'event',
            placeId: null,
            look: 'default',
          },
          sourceIds: [],
        },
        {
          op: 'save_participation',
          participationId: ids.participationId,
          version: participationVersionOf(
            {
              ...part,
              id: ids.participationId,
              roleLabel: '',
              headline: '',
              narrative: split.moved,
              editorialOrder: 0,
            },
            ids.eventId,
          ),
          sourceIds: [...part.sourceIds],
        },
        ruleOperation(inside, { eventId: ids.eventId, kind: 'momentary' }),
        participationOperation({ ...part, narrative: split.kept }, parentId),
      ],
    },
  };
}

/** The form after the sub-event was made: the part keeps what was left of its account. */
export function withKeptAccount(
  form: EventForm,
  participationId: string,
  kept: ParticipantDraft['narrative'],
): EventForm {
  return {
    ...form,
    participants: form.participants.map((row) =>
      row.id === participationId ? { ...row, narrative: kept } : row,
    ),
  };
}
