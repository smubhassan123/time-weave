import { z } from 'zod';

import { eventAssetsSchema } from './assets';
import {
  citationsSchema,
  entityVersionSchema,
  eventVersionSchema,
  featuredComparisonVersionSchema,
  participationVersionSchema,
  placeVersionSchema,
  readingPathItemSchema,
  readingPathVersionSchema,
  sourceVersionSchema,
} from './content';
import {
  isPlacedOnce,
  passageLinksSchema,
  passageVersionSchema,
  PLACEMENT_MESSAGE,
} from './passages';
import {
  entityTypeSchema,
  idSchema,
  nonBlankSchema,
  readinessSchema,
  roleKeySchema,
  slugSchema,
} from './primitives';
import { timingRuleSchema } from './rules';

/**
 * A workspace edit (plan 7.3): the batch of operations the author saves at once, and the log
 * entries it leaves behind. The service in `src/server/workspace` parses every edit with
 * `workspaceEditSchema` and reads the log back with `changedRecordSchema` and
 * `readinessChangeSchema` when it undoes one.
 *
 * Content operations carry the version shapes of `content.ts` and `rules.ts`, which already
 * hold the id of the record they write (`entityId`, `eventId`), so an id is stated once.
 * Operations that create a record use an id the client allocated, so one batch can create an
 * event and a rule that points at it, and an import can keep its ids stable (plan 7.8).
 */

/** The records an edit can write, as the revision log names them. */
export const recordTypeSchema = z.enum([
  'entity',
  'event',
  'participation',
  'timing_rule',
  'source',
  'place',
  'passage',
  'reading_path',
  'featured_comparison',
]);
export type RecordType = z.infer<typeof recordTypeSchema>;

/** A lifespan event is created with its entity and shows as a lifespan (plan 2.2). */
const lifespanVersionSchema = eventVersionSchema.refine(
  (event) => event.displayClass === 'lifespan',
  { error: 'A lifespan event has display class "lifespan"', path: ['displayClass'] },
);

const createEntitySchema = z.strictObject({
  op: z.literal('create_entity'),
  slug: slugSchema,
  entityType: entityTypeSchema,
  version: entityVersionSchema,
  citations: citationsSchema,
  lifespan: z.strictObject({ slug: slugSchema, version: lifespanVersionSchema }),
});

const saveEntitySchema = z.strictObject({
  op: z.literal('save_entity'),
  version: entityVersionSchema,
  citations: citationsSchema,
});

/**
 * The files attached to the new revision of an event, each a verified asset (plan 13.1). Left
 * out, a revision keeps the attachments of the one before it (ADR 0002, child rows copied
 * forward); given, they are exactly the attachments of the new revision.
 */
const createEventSchema = z.strictObject({
  op: z.literal('create_event'),
  slug: slugSchema,
  version: eventVersionSchema,
  citations: citationsSchema,
  assets: eventAssetsSchema.optional(),
});

const saveEventSchema = z.strictObject({
  op: z.literal('save_event'),
  version: eventVersionSchema,
  citations: citationsSchema,
  assets: eventAssetsSchema.optional(),
});

/** A new participation, or the next revision of one (same entity, event, and role). */
const saveParticipationSchema = z.strictObject({
  op: z.literal('save_participation'),
  participationId: idSchema,
  version: participationVersionSchema,
  citations: citationsSchema,
});

/** The role is part of a participation's identity, so changing it makes a new participation. */
const changeParticipationRoleSchema = z.strictObject({
  op: z.literal('change_participation_role'),
  participationId: idSchema,
  newParticipationId: idSchema,
  roleKey: roleKeySchema,
});

const removeParticipationSchema = z.strictObject({
  op: z.literal('remove_participation'),
  participationId: idSchema,
});

/** A new rule, or a replacement: the next revision of the same rule is the one active version. */
const saveRuleSchema = z.strictObject({
  op: z.literal('save_rule'),
  ruleId: idSchema,
  rule: timingRuleSchema,
  citations: citationsSchema,
});

const removeRuleSchema = z.strictObject({ op: z.literal('remove_rule'), ruleId: idSchema });

const saveSourceSchema = z.strictObject({
  op: z.literal('save_source'),
  sourceId: idSchema,
  version: sourceVersionSchema,
});

const savePlaceSchema = z.strictObject({
  op: z.literal('save_place'),
  placeId: idSchema,
  version: placeVersionSchema,
});

/**
 * A passage is created with its links (none, for one placed by an era or not at all). The
 * kind is the reference's and never changes.
 */
const createPassageSchema = z
  .strictObject({
    op: z.literal('create_passage'),
    passageId: idSchema,
    slug: slugSchema,
    version: passageVersionSchema,
    links: passageLinksSchema,
  })
  .refine((passage) => isPlacedOnce(passage.version.eraKey, passage.links.length), {
    error: PLACEMENT_MESSAGE,
    path: ['links'],
  });

/**
 * The next revision of a passage. Left out, `links` are copied forward from the revision
 * before it (ADR 0002); given, they are exactly the links of the new revision.
 */
const savePassageSchema = z
  .strictObject({
    op: z.literal('save_passage'),
    passageId: idSchema,
    version: passageVersionSchema,
    links: passageLinksSchema.optional(),
  })
  .refine((passage) => isPlacedOnce(passage.version.eraKey, passage.links?.length ?? 0), {
    error: PLACEMENT_MESSAGE,
    path: ['links'],
  });

/** A new revision that keeps everything of the passage but its links. */
const savePassageLinksSchema = z.strictObject({
  op: z.literal('save_passage_links'),
  passageId: idSchema,
  links: passageLinksSchema,
});

/** The slug is given when the path is created and never changes. */
const saveReadingPathSchema = z
  .strictObject({
    op: z.literal('save_reading_path'),
    pathId: idSchema,
    slug: slugSchema.optional(),
    version: readingPathVersionSchema,
    items: z.array(readingPathItemSchema),
  })
  .refine((path) => new Set(path.items.map((item) => item.itemId)).size === path.items.length, {
    error: 'Each item has its own id',
    path: ['items'],
  })
  .refine((path) => new Set(path.items.map((item) => item.position)).size === path.items.length, {
    error: 'Each item has its own position',
    path: ['items'],
  });

/** The slug is given when the comparison is created and never changes. */
const saveFeaturedComparisonSchema = z.strictObject({
  op: z.literal('save_featured_comparison'),
  comparisonId: idSchema,
  slug: slugSchema.optional(),
  version: featuredComparisonVersionSchema,
});

/** The records that are ready or draft (plan 7.4). */
export const readinessTypeSchema = z.enum([
  'entity',
  'event',
  'reading_path',
  'featured_comparison',
  'passage',
]);

/** Entities, events, reading paths, featured comparisons, and passages are ready or draft (plan 7.4). */
const setReadinessSchema = z.strictObject({
  op: z.literal('set_readiness'),
  type: readinessTypeSchema,
  id: idSchema,
  readiness: readinessSchema,
});

/**
 * Puts an item back to what the live release shows (M83): a new revision that copies the one the
 * release pins, the same for the parts the item owns, and the item ready again. It reads the
 * release itself, so it names only the item.
 */
const revertToReleaseSchema = z.strictObject({
  op: z.literal('revert_to_release'),
  type: readinessTypeSchema,
  id: idSchema,
});

/**
 * Archives an entity, event, reading path, featured comparison, source, or passage. `redirectTo` archives
 * an entity or event as a duplicate of that item. A source that is still cited is archived all
 * the same: the check then reports every citation of it until the author removes it or restores
 * the source (ADR 0002).
 */
const archiveSchema = z.strictObject({
  op: z.literal('archive'),
  type: z.enum([...readinessTypeSchema.options, 'source']),
  id: idSchema,
  redirectTo: idSchema.optional(),
});

export const operationSchema = z.discriminatedUnion('op', [
  createEntitySchema,
  saveEntitySchema,
  createEventSchema,
  saveEventSchema,
  saveParticipationSchema,
  changeParticipationRoleSchema,
  removeParticipationSchema,
  saveRuleSchema,
  removeRuleSchema,
  saveSourceSchema,
  savePlaceSchema,
  createPassageSchema,
  savePassageSchema,
  savePassageLinksSchema,
  saveReadingPathSchema,
  saveFeaturedComparisonSchema,
  setReadinessSchema,
  revertToReleaseSchema,
  archiveSchema,
]);
export type Operation = z.infer<typeof operationSchema>;

export const workspaceEditSchema = z.strictObject({
  summary: nonBlankSchema,
  operations: z.array(operationSchema).min(1),
});
export type WorkspaceEdit = z.infer<typeof workspaceEditSchema>;

/**
 * `POST /author/edits/ready`: marks every draft ready in one edit, or only the drafts of one
 * record type.
 */
export const markAllReadyRequestSchema = z.strictObject({ type: readinessTypeSchema.optional() });
export type MarkAllReadyRequest = z.infer<typeof markAllReadyRequestSchema>;

/** Undoing an edit. The summary defaults to "Undo: " and the summary of the edit. */
export const undoRequestSchema = z.strictObject({
  editId: idSchema,
  summary: nonBlankSchema.optional(),
});
export type UndoRequest = z.infer<typeof undoRequestSchema>;

// The log ---------------------------------------------------------------------------------------

export const changeKindSchema = z.enum([
  'created',
  'revised',
  'archived',
  'unarchived',
  'restored',
]);
export type ChangeKind = z.infer<typeof changeKindSchema>;

/**
 * One record an edit touched (`workspace_edits.changed_records`). `revision` is the version the
 * edit wrote, or the unchanged current one for an archive or unarchive.
 */
export const changedRecordSchema = z.strictObject({
  type: recordTypeSchema,
  id: idSchema,
  revision: z.int().min(1),
  change: changeKindSchema,
  /**
   * The entity or event an archive pointed readers at, on an `archived` entry (and carried onto
   * the `unarchived` entry that undoes it), so redoing the archive restores the redirect.
   */
  redirectTo: idSchema.optional(),
});
export type ChangedRecord = z.infer<typeof changedRecordSchema>;

/** One readiness flag an edit changed (`workspace_edits.readiness_changes`). */
export const readinessChangeSchema = z.strictObject({
  type: readinessTypeSchema,
  id: idSchema,
  from: readinessSchema,
  to: readinessSchema,
});
export type ReadinessChange = z.infer<typeof readinessChangeSchema>;
