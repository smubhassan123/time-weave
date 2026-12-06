import { passageLabel } from '@/shared/authoring';
import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import { MAX_LINK_NOTE_LENGTH, passageRelationSchema, relationProblem } from '@/shared/model';
import type {
  CollectionNames,
  PassageKind,
  PassageLink,
  PassageOption,
  PassageRelation,
  WorkspaceEdit,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { createPassageOperation } from './passage-edit';
import { hasPassageErrors, validatePassageForm, versionOfPassageForm } from './passage-form';
import type { PassageForm, PassageFormErrors } from './passage-form';

const text = strings.author.passage.event;

/** A passage linked to the event, and the link that says how. */
export interface EventPassage {
  readonly passage: PassageOption;
  readonly link: PassageLink;
}

/** What the author states about a link: how the passage is tied to the event, and why. */
export interface LinkFields {
  readonly relation: PassageRelation;
  /** As typed; blank is none. */
  readonly note: string;
}

/** The relations a passage of this kind can have: a verse is revealed, a hadith said, either may be about. */
export const relationsFor = (kind: PassageKind): PassageRelation[] =>
  passageRelationSchema.options.filter((relation) => relationProblem(kind, relation) === null);

/** The relation a new link starts with. */
export const defaultRelation = (kind: PassageKind): PassageRelation =>
  kind === 'quran' ? 'revealed_during' : 'said_during';

/** The passages linked to the event, one for each link, in the order the passages are listed in. */
export function passagesOfEvent(
  eventId: string,
  passages: readonly PassageOption[],
): EventPassage[] {
  return passages.flatMap((passage) =>
    passage.links
      .filter((link) => link.eventId === eventId)
      .map((link): EventPassage => ({ passage, link })),
  );
}

/**
 * The passages the picker offers: those not yet linked to the event whose reference or meaning
 * has the words typed (all of them for nothing typed).
 */
export function linkablePassages(
  eventId: string,
  passages: readonly PassageOption[],
  collections: CollectionNames,
  query: string,
): PassageOption[] {
  const wanted = normalizeSearchText(query);
  return passages.filter(
    (passage) =>
      !passage.links.some((link) => link.eventId === eventId) &&
      normalizeSearchText(
        `${passageLabel(passage.reference, collections)} ${passage.translation}`,
      ).includes(wanted),
  );
}

/** The link as the model has it: a blank note is none. */
const linkOf = (eventId: string, fields: LinkFields): PassageLink => {
  const note = fields.note.trim();
  return {
    eventId,
    relation: fields.relation,
    ...(note === '' ? {} : { note }),
  };
};

/** What is wrong with a link, in words the author can act on, or `null`. */
export function linkProblem(
  passage: PassageOption,
  eventId: string,
  fields: LinkFields,
  replacing: PassageLink | null,
): string | null {
  const problem = relationProblem(passage.reference.kind, fields.relation);
  if (problem !== null) {
    return problem;
  }
  if (fields.note.trim().length > MAX_LINK_NOTE_LENGTH) {
    return fillTemplate(text.noteTooLong, { max: MAX_LINK_NOTE_LENGTH });
  }
  const twin = passage.links.some(
    (link) => link.eventId === eventId && link.relation === fields.relation && link !== replacing,
  );
  return twin ? strings.author.passage.event.twin : null;
}

export type LinkPlan =
  | {
      readonly ok: true;
      readonly edit: WorkspaceEdit;
      /** The passage as it is once the edit is saved. */
      readonly passage: PassageOption;
    }
  | { readonly ok: false; readonly message: string };

const summaryOf = (
  template: string,
  passage: PassageOption,
  collections: CollectionNames,
  eventTitle: string,
): string =>
  fillTemplate(template, {
    reference: passageLabel(passage.reference, collections),
    title: eventTitle,
  });

/**
 * The edit that gives a passage these links, in place of the ones it has: a passage's links
 * belong to it (one set for each revision), so linking an event is a new revision of the passage
 * with the event's link in or out. The links of other events stay as they are.
 */
function saveLinks(
  passage: PassageOption,
  links: readonly PassageLink[],
  summary: string,
): LinkPlan {
  return {
    ok: true,
    edit: {
      summary,
      operations: [{ op: 'save_passage_links', passageId: passage.id, links: [...links] }],
    },
    passage: { ...passage, links: [...links] },
  };
}

/** Links the event to a passage that is already here. */
export function planLinkPassage(
  passage: PassageOption,
  eventId: string,
  eventTitle: string,
  fields: LinkFields,
  collections: CollectionNames,
): LinkPlan {
  const problem = linkProblem(passage, eventId, fields, null);
  if (problem !== null) {
    return { ok: false, message: problem };
  }
  return saveLinks(
    passage,
    [...passage.links, linkOf(eventId, fields)],
    summaryOf(text.summaries.linked, passage, collections, eventTitle),
  );
}

/** Changes how a passage is tied to the event, or the note on it. */
export function planChangeLink(
  { passage, link }: EventPassage,
  eventTitle: string,
  fields: LinkFields,
  collections: CollectionNames,
): LinkPlan {
  const problem = linkProblem(passage, link.eventId, fields, link);
  if (problem !== null) {
    return { ok: false, message: problem };
  }
  return saveLinks(
    passage,
    passage.links.map((candidate) =>
      candidate === link ? linkOf(link.eventId, fields) : candidate,
    ),
    summaryOf(text.summaries.noted, passage, collections, eventTitle),
  );
}

/** Takes the event off the passage. The passage stays, linked to the others it has. */
export function planUnlink(
  { passage, link }: EventPassage,
  eventTitle: string,
  collections: CollectionNames,
): LinkPlan {
  return saveLinks(
    passage,
    passage.links.filter((candidate) => candidate !== link),
    summaryOf(text.summaries.unlinked, passage, collections, eventTitle),
  );
}

export type NewPassagePlan =
  | { readonly ok: true; readonly edit: WorkspaceEdit; readonly passage: PassageOption }
  | { readonly ok: false; readonly errors: PassageFormErrors; readonly message: string | null };

/**
 * "New passage" in place: makes the passage and links it to the event in the one edit, as a
 * draft, so one undo takes both away. The form is the passage editor's, checked the same way.
 */
export function planNewPassage(
  form: PassageForm,
  fields: LinkFields,
  ids: { readonly passageId: string; readonly eventId: string },
  eventTitle: string,
  collections: CollectionNames,
): NewPassagePlan {
  const errors = validatePassageForm(form, 1);
  if (hasPassageErrors(errors)) {
    return { ok: false, errors, message: null };
  }
  const version = versionOfPassageForm(form);
  const problem = relationProblem(version.reference.kind, fields.relation);
  if (problem !== null) {
    return { ok: false, errors: {}, message: problem };
  }
  if (fields.note.trim().length > MAX_LINK_NOTE_LENGTH) {
    return {
      ok: false,
      errors: {},
      message: fillTemplate(text.noteTooLong, { max: MAX_LINK_NOTE_LENGTH }),
    };
  }
  const link = linkOf(ids.eventId, fields);
  const passage: PassageOption = {
    id: ids.passageId,
    reference: version.reference,
    arabic: version.arabic,
    translation: version.translation,
    eraKey: null,
    readiness: 'draft',
    links: [link],
  };
  return {
    ok: true,
    edit: {
      summary: summaryOf(text.summaries.made, passage, collections, eventTitle),
      operations: [createPassageOperation(form, ids.passageId, collections, [link])],
    },
    passage,
  };
}
