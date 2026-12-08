import { z } from 'zod';

import { checkResponseSchema, releaseSummarySchema } from './author-api';
import { readinessTypeSchema } from './edits';
import { dateWordsSchema, idSchema, readinessSchema } from './primitives';

/**
 * What the workspace screen (W13) reads: the attention list, what changed since the live
 * release, and the release history. The server in `src/server/author` builds it from the same
 * plan a publish uses, and the page draws it. Every object is strict.
 */

/** A page of the author's screens: the editor of an entity, event, reading path, featured comparison, source, or passage. */
export const workspaceTargetSchema = z.strictObject({
  type: z.enum(['entity', 'event', 'reading_path', 'featured_comparison', 'source', 'passage']),
  id: idSchema,
});
export type WorkspaceTarget = z.infer<typeof workspaceTargetSchema>;

/**
 * What an attention row is about, in the order the list shows them. The first six stop a
 * publish (`blocksPublishing`); the rest are quiet and only ever advise.
 */
export const attentionKindSchema = z.enum([
  'clash',
  'draft_link',
  'draft_mention',
  'image',
  'problem',
  'pending',
  'name_as_text',
  'honorific',
  'unresolved',
]);
export type AttentionKind = z.infer<typeof attentionKindSchema>;

const NON_BLOCKING: readonly AttentionKind[] = [
  'pending',
  'name_as_text',
  'honorific',
  'unresolved',
];

/** Whether a row of this kind stops a publish (plan 7.2, 7.4). */
export const blocksPublishing = (kind: AttentionKind): boolean => !NON_BLOCKING.includes(kind);

export const attentionItemSchema = z.strictObject({
  kind: attentionKindSchema,
  title: z.string(),
  detail: z.string(),
  /** Where the row's action leads; `null` when the item has no page of its own. */
  target: workspaceTargetSchema.nullable(),
  /** A clash's rules, in plain words, each linked to where it is edited. */
  rules: z.array(z.strictObject({ text: z.string(), target: workspaceTargetSchema.nullable() })),
});
export type AttentionItem = z.infer<typeof attentionItemSchema>;

/** What a row of "Changed since release N" is, in the words of the author's lists. */
export const workspaceItemKindSchema = z.enum([
  'person',
  'polity',
  'group',
  'event',
  'reading_path',
  'featured_comparison',
  'passage',
]);
export type WorkspaceItemKind = z.infer<typeof workspaceItemKindSchema>;

export const changeItemSchema = z.strictObject({
  kind: workspaceItemKindSchema,
  /** The record type the readiness edit names. */
  type: z.enum(['entity', 'event', 'reading_path', 'featured_comparison', 'passage']),
  id: idSchema,
  title: z.string(),
  /** `new`: not in the live release; `changed`: a newer revision than the live release holds; `removed`: in the live release, but a draft now. */
  what: z.enum(['new', 'changed', 'removed']),
  /** What changed, when the revisions say ("2 steps reordered"); `null` when they do not. */
  detail: z.string().nullable(),
  readiness: readinessSchema,
});
export type ChangeItem = z.infer<typeof changeItemSchema>;

export const overviewSchema = z.strictObject({
  check: checkResponseSchema,
  /**
   * The ready changes: ready entities, events (not lifespans), reading paths, featured
   * comparisons, and passages that are `new` or `changed` against the live release, so a publish
   * would add or update them. Items the release already holds as they are do not count.
   */
  ready: z.int().min(0),
  drafts: z.int().min(0),
  attention: z.array(attentionItemSchema),
  changes: z.strictObject({
    /** The number of the live release; `null` before the first one. */
    since: z.int().min(1).nullable(),
    items: z.array(changeItemSchema),
    /** How many more changed than the list holds. */
    more: z.int().min(0),
    /** How many items of each type are drafts, over all items, not just the ones listed. */
    draftCounts: z.record(readinessTypeSchema, z.int().min(0)),
  }),
  releases: z.array(releaseSummarySchema),
});
export type Overview = z.infer<typeof overviewSchema>;

// Bounds (FU-41, FU-82) -------------------------------------------------------------------------

/** `GET /author/bounds?eventId=&entityId=`: the event, and optionally whose age at it is wanted. */
export const boundsQuerySchema = z.strictObject({
  eventId: idSchema,
  entityId: idSchema.optional(),
});
export type BoundsQuery = z.infer<typeof boundsQuerySchema>;

/**
 * What the engine says about one event as the next release would hold it, in the reading page's
 * own words: `available`; `draft` when the event is not part of the next release; `unavailable`
 * when the check found problems or a contradiction, so nothing is solved yet.
 */
export const boundsResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('available'),
    /** `null` when the rules give the event no calendar bound at all. */
    dates: dateWordsSchema.nullable(),
    /** The age of the asked entity at the event; `null` when there is none to say. */
    age: z.strictObject({ lunar: z.string(), solar: z.string() }).nullable(),
  }),
  z.strictObject({ status: z.literal('draft') }),
  z.strictObject({
    status: z.literal('unavailable'),
    reason: z.enum(['validation', 'contradiction']),
  }),
]);
export type BoundsResponse = z.infer<typeof boundsResponseSchema>;
