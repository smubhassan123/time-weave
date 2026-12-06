import { passageLabel } from '@/shared/authoring';
import { fillTemplate } from '@/shared/helpers';
import type {
  CollectionNames,
  ImportDraft,
  ImportUnmatchedPerson,
  Operation,
  SourceOption,
  WorkspaceEdit,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { newEventForm } from './event-form';
import type { EventForm } from './event-form';
import { newParticipantDraft } from './event-participants';
import type { ParticipantDraft } from './event-participants';
import { draftOfRule } from './event-rules';
import type { NewSource } from './source-citations';

const text = strings.author.event.editor.importFile;

/** A person of the file the form could not fill in, as the row shows it: what was written, and what is left to choose. */
export interface ParticipantFlag {
  readonly person: Pick<ImportUnmatchedPerson, 'name' | 'role' | 'reason'> | null;
  /** The role as the file wrote it, when no role of the workspace has that key or label. */
  readonly role: string | null;
  readonly name: string;
}

/**
 * What a markdown file of one new event gives the new event form (M58): the form itself, and the
 * parts of the event that the form does not hold but the first save writes with it.
 */
export interface EventImport {
  /** The id the event is saved with, which the passages of the file already point at. */
  readonly eventId: string;
  /** The address the file gave the event, so a file dropped again finds it. */
  readonly slug: string;
  /** The event's summary: the form leaves it as it is (M26). */
  readonly summary: string | null;
  readonly form: EventForm;
  /** The books the file named that the workspace does not have yet. */
  readonly newSources: readonly NewSource[];
  /** The passages the file brings, created or changed with the event. */
  readonly passageOps: readonly Operation[];
  /** The passages as the author reads them: "Qur’an 33:9-10 (about)". */
  readonly passages: readonly string[];
  /** The rows of the form with something left to fix, by participation id. */
  readonly flags: Readonly<Record<string, ParticipantFlag>>;
  readonly place: ImportDraft['place'];
}

/**
 * The new event form for the draft a preview answered, or `null` when the draft has no event.
 * Participants the workspace could not match are rows with the person or the role still to
 * choose, flagged with what the file said. Nothing here is saved: it is the form of an event
 * the author has typed, and `withImport` adds what the form does not hold at the first save.
 */
export function eventImportOf(
  draft: ImportDraft,
  known: readonly SourceOption[],
  collections: CollectionNames,
  newId: () => string,
): EventImport | null {
  const create = draft.operations.find((operation) => operation.op === 'create_event');
  if (create?.op !== 'create_event') {
    return null;
  }
  const { version } = create;
  const ctx = { eventId: draft.eventId, kind: version.kind };
  const matched: ParticipantDraft[] = [];
  const rules = [];
  const newSources: NewSource[] = [];
  const passageOps: Operation[] = [];
  const passages: string[] = [];
  for (const operation of draft.operations) {
    if (operation.op === 'save_participation') {
      matched.push({
        id: operation.participationId,
        entityId: operation.version.entityId,
        roleKey: operation.version.roleKey,
        roleLabel: operation.version.roleLabel ?? '',
        headline: operation.version.headline ?? '',
        impliedRulesEnabled: operation.version.impliedRulesEnabled,
        narrative: operation.version.narrative,
        editorialOrder: operation.version.editorialOrder,
        citations: [...operation.citations],
      });
    } else if (operation.op === 'save_rule') {
      rules.push(
        draftOfRule(
          { ruleId: operation.ruleId, rule: operation.rule, citations: [...operation.citations] },
          ctx,
        ),
      );
    } else if (operation.op === 'save_source') {
      if (!known.some((source) => source.id === operation.sourceId)) {
        newSources.push({
          id: operation.sourceId,
          kind: operation.version.kind,
          title: operation.version.title,
          author: operation.version.author,
        });
      }
    } else if (operation.op === 'create_passage' || operation.op === 'save_passage') {
      passageOps.push(operation);
      const link = (operation.links ?? []).find((each) => each.eventId === draft.eventId);
      passages.push(
        fillTemplate(text.passage, {
          reference: passageLabel(operation.version.reference, collections),
          relation: link?.relation ?? '',
        }),
      );
    }
  }
  const flags: Record<string, ParticipantFlag> = {};
  const unmatched = draft.people.map((person): ParticipantDraft => {
    const row = {
      ...newParticipantDraft(newId(), [...matched]),
      entityId: person.entityId ?? '',
      roleKey: person.roleKey ?? '',
    };
    matched.push(row);
    flags[row.id] = {
      name: person.name,
      person: person.entityId === null ? person : null,
      role: person.roleKey === null ? person.role : null,
    };
    return row;
  });
  const form: EventForm = {
    ...newEventForm(),
    title: version.title,
    titleAr: version.titleAr ?? '',
    kind: version.kind,
    displayClass: version.displayClass,
    placeId: version.placeId ?? '',
    look: version.look,
    citations: [...create.citations],
    rules,
    participants: [
      ...matched
        .filter((row) => !unmatched.includes(row))
        .sort((a, b) => a.editorialOrder - b.editorialOrder),
      ...unmatched,
    ],
    body: version.body,
  };
  return {
    eventId: draft.eventId,
    slug: draft.slug,
    summary: version.summary,
    form,
    newSources,
    passageOps,
    passages,
    flags,
    place: draft.place,
  };
}

/**
 * The edit that saves the event with what the file brought that the form does not hold: its
 * address, and its passages, saved in the same edit so the event and its passages are written
 * together or not at all.
 */
export function withImport(edit: WorkspaceEdit, imported: EventImport): WorkspaceEdit {
  const operations = edit.operations.map((operation) =>
    operation.op === 'create_event' ? { ...operation, slug: imported.slug } : operation,
  );
  return { ...edit, operations: [...operations, ...imported.passageOps] };
}
