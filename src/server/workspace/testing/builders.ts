import 'server-only';

import { expect } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION, accountFieldSchema, storyFieldSchema } from '@/shared/model';
import type {
  AccountField,
  EntityVersion,
  EventVersion,
  Operation,
  PassageLink,
  PassageVersion,
  StoryField,
  TimingRule,
} from '@/shared/model';

/** Matches any timestamp string, such as an `archived_at` the service set from its clock. */
export const ANY_TIME = expect.any(String) as string;

/** A valid uuid that is easy to tell apart: `id(7)` ends in 7. */
export function id(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

export function entityVersion(entityId: string, displayName = 'Abu Bakr'): EntityVersion {
  return {
    entityId,
    displayName,
    names: { version: 1, english: displayName },
    aliases: [],
    summary: null,
    about: null,
    isOngoing: false,
    honorificKey: null,
    avatarKey: null,
    imageryPolicy: 'default',
  };
}

export function eventVersion(
  eventId: string,
  title = 'The Hijra',
  displayClass: EventVersion['displayClass'] = 'event',
): EventVersion {
  return {
    eventId,
    title,
    titleAr: null,
    summary: null,
    body: null,
    kind: displayClass === 'event' ? 'momentary' : 'duration',
    displayClass,
    placeId: null,
    look: 'default',
  };
}

/** A story or an account of one paragraph, made of the given inline nodes (valid, or it throws). */
const paragraphDoc = (inline: readonly unknown[]) => ({
  schemaVersion: RICH_TEXT_SCHEMA_VERSION,
  doc: { type: 'doc', content: [{ type: 'paragraph', content: inline }] },
});
export const storyOf = (...inline: unknown[]): StoryField =>
  storyFieldSchema.parse(paragraphDoc(inline));
export const accountOf = (...inline: unknown[]): AccountField =>
  accountFieldSchema.parse(paragraphDoc(inline));

export const textNode = (text: string) => ({ type: 'text', text });
export const mentionNode = (entityId: string) => ({ type: 'entityMention', attrs: { entityId } });
export const honorificNode = (key: string) => ({ type: 'honorific', attrs: { key } });

/** A person and the event that is their lifespan, created together. */
export function createEntityOp(
  entityId: string,
  lifespanId: string,
  slug = 'abu-bakr',
  displayName = 'Abu Bakr',
): Extract<Operation, { op: 'create_entity' }> {
  return {
    op: 'create_entity',
    slug,
    entityType: 'person',
    version: entityVersion(entityId, displayName),
    citations: [],
    lifespan: {
      slug: `${slug}-lifespan`,
      version: eventVersion(lifespanId, `${displayName}'s life`, 'lifespan'),
    },
  };
}

export function createEventOp(
  eventId: string,
  slug = 'the-hijra',
  title = 'The Hijra',
): Extract<Operation, { op: 'create_event' }> {
  return { op: 'create_event', slug, version: eventVersion(eventId, title), citations: [] };
}

/** "A ends before B starts": the rule relating two events that the author most often writes. */
export function beforeRule(a: string, b: string, strict = true): TimingRule {
  return {
    kind: 'endpoint_order',
    eventA: { eventId: a, endpoint: 'end' },
    eventB: { eventId: b, endpoint: 'start' },
    definition: { strict },
    definitionSchemaVersion: 1,
    originalText: null,
    normalizationState: 'not_required',
    normalizationPolicyVersion: null,
    sourceCalendar: null,
    sourcePrecision: null,
    yearCountForm: null,
  };
}

export function saveRuleOp(
  ruleId: string,
  rule: TimingRule,
): Extract<Operation, { op: 'save_rule' }> {
  return { op: 'save_rule', ruleId, rule, citations: [] };
}

export function participationOp(
  participationId: string,
  entityId: string,
  eventId: string,
  roleKey = 'participant',
): Extract<Operation, { op: 'save_participation' }> {
  return {
    op: 'save_participation',
    participationId,
    version: {
      entityId,
      eventId,
      roleKey,
      roleLabel: null,
      headline: null,
      narrative: null,
      editorialOrder: 0,
      impliedRulesEnabled: true,
    },
    citations: [],
  };
}

/** A comparison of the given lives, in lane order, with no window and the default calendars. */
export function saveComparisonOp(
  comparisonId: string,
  entityIds: string[],
  slug: string | null = 'two-lives',
): Extract<Operation, { op: 'save_featured_comparison' }> {
  return {
    op: 'save_featured_comparison',
    comparisonId,
    ...(slug === null ? {} : { slug }),
    version: {
      title: 'Two lives',
      summary: null,
      entityIds,
      mode: 'lanes',
      viewWindow: null,
      displayCalendars: ['hijri', 'ce'],
    },
  };
}

/** Al-Ahzab 33:9-10, with the author's own translation and no source, note, era, or links. */
export function passageVersion(overrides: Partial<PassageVersion> = {}): PassageVersion {
  return {
    reference: { kind: 'quran', surah: 33, firstAyah: 9, lastAyah: 10 },
    arabic: 'يَا أَيُّهَا الَّذِينَ آمَنُوا',
    transliteration: null,
    translation: 'O you who believe',
    sourceId: null,
    note: null,
    eraKey: null,
    ...overrides,
  };
}

export function createPassageOp(
  passageId: string,
  links: PassageLink[] = [],
  overrides: Partial<PassageVersion> = {},
  slug = 'quran-33-9-10',
): Extract<Operation, { op: 'create_passage' }> {
  return {
    op: 'create_passage',
    passageId,
    slug,
    version: passageVersion(overrides),
    links,
  };
}
