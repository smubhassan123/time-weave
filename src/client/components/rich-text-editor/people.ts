import { nameTexts } from '@/shared/conventions';
import type { EntityNamesV1 } from '@/shared/conventions';
import type { MentionTarget } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { EventListItem, SimilarEntityCandidate } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.richTextEditor.picker;

/** The people, polities, and groups the picker offers, with every text that names each. */
export interface PersonTarget extends MentionTarget {
  readonly entity: SimilarEntityCandidate;
}

export interface EventTarget extends MentionTarget {
  readonly event: EventListItem;
}

export const personTargetOf = (entity: SimilarEntityCandidate): PersonTarget => ({
  id: entity.id,
  forms: nameTexts(entity.displayName, entity.aliases, entity.names as Partial<EntityNamesV1>),
  entity,
});

export const eventTargetOf = (event: EventListItem): EventTarget => ({
  id: event.id,
  forms: event.titleAr === null ? [event.title] : [event.title, event.titleAr],
  event,
});

/** The pigment of a person's thread in the editor: the same one every time for the same id. */
export function threadColor(id: string): string {
  let sum = 0;
  for (const character of id) {
    sum += character.codePointAt(0) ?? 0;
  }
  return `var(--thread-${String((sum % 7) + 1)})`;
}

const MAX_LINE = 70;

/** The part of a name or summary that tells people with the same name apart. */
function distinguishing(entity: SimilarEntityCandidate): string | null {
  const summary = entity.summary?.trim();
  const named = ['nasab', 'laqab', 'kunya', 'nisba']
    .map((part) => entity.names[part])
    .find((value): value is string => typeof value === 'string' && value.trim() !== '');
  const line = summary === undefined || summary === '' ? named : summary;
  if (line === undefined) {
    return null;
  }
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE - 1)}…` : line;
}

/**
 * The line under a name in the picker: the kind, and what tells it from a namesake ("Person ·
 * led the confederates"). M8t shows two people called Abū Sufyān this way.
 */
export function personLine(entity: SimilarEntityCandidate): string {
  const kind = text.kinds[entity.entityType];
  const detail = distinguishing(entity);
  const parts = [
    kind,
    ...(detail === null ? [] : [detail]),
    ...(entity.readiness === 'draft' ? [text.draft] : []),
  ];
  return parts.join(' · ');
}

/** The line under an event in the picker: that it is an event, its kind, and a draft's state. */
export function eventLine(event: EventListItem): string {
  const owner = event.lifespanOf;
  const kind = owner === null ? text.eventKinds[event.kind] : owner.name;
  return [
    text.event,
    kind,
    ...(event.readiness === 'draft' ? [text.draft] : []),
    text.linksNotMentions,
  ].join(' · ');
}

/** The prompt of the "keep as plain text" row. */
export const keepPlainText = (typed: string): string =>
  fillTemplate(text.keepPlain, { text: typed });
