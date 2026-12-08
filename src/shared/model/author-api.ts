import { z } from 'zod';

import { changedRecordSchema, readinessChangeSchema } from './edits';
import { derivationSchema } from './engine-answers';
import { dateWordsSchema, idSchema } from './primitives';

/**
 * The author API's responses (plan 9.5), and the one request that is not a workspace edit. The
 * server in `src/server/author` builds each answer and the browser's API utility parses it with
 * these schemas. An edit's request is `workspaceEditSchema` (`edits.ts`). Every object is
 * strict, so the two sides cannot drift apart without a test failing.
 */

// The check (plan 7.2) --------------------------------------------------------------------------

/** The kind of record a problem is about. Roles are not pinned in a release, so they are not here. */
export const itemTypeSchema = z.enum([
  'entity',
  'event',
  'participation',
  'timing_rule',
  'source',
  'place',
  'reading_path',
  'featured_comparison',
  'passage',
]);
export type ItemType = z.infer<typeof itemTypeSchema>;

export const itemRefSchema = z.strictObject({ type: itemTypeSchema, id: idSchema });
export type ItemRef = z.infer<typeof itemRefSchema>;

/**
 * Why a release is not built from the author's data:
 * - `draft`, `archived`, `missing`: the item refers to something the release does not hold,
 *   because it is a draft, archived, or does not exist.
 * - `lifespan_readiness`: an entity and its lifespan event are not both ready or both draft.
 * - `image_incomplete`: an image has no caption or no classification.
 * - `asset_unavailable`: an image's or attachment's file is not a verified upload.
 * - `imagery_policy`: a figurative image (of a person) goes with an entity whose imagery policy
 *   does not allow it (plan 11.7), attached to an event or inside the text of an event or entity.
 * - `invalid_data`: a stored rule or text does not read as its schema says.
 * - `compile`: the timing compiler could not use a rule, participation, or entity.
 */
export const problemCodeSchema = z.enum([
  'draft',
  'archived',
  'missing',
  'lifespan_readiness',
  'image_incomplete',
  'asset_unavailable',
  'imagery_policy',
  'invalid_data',
  'compile',
]);
export type ProblemCode = z.infer<typeof problemCodeSchema>;

/** One thing that stops a release, with a message the author can act on. */
export const validationProblemSchema = z.strictObject({
  code: problemCodeSchema,
  /** The item with the problem. */
  item: itemRefSchema,
  /** What it refers to, when the problem is a reference. An asset is not an item of the release. */
  refers: z
    .strictObject({ type: z.union([itemTypeSchema, z.literal('asset')]), id: idSchema })
    .nullable(),
  message: z.string(),
});
export type ValidationProblem = z.infer<typeof validationProblemSchema>;

/** A rule of a conflict: an author rule with the revision the check used, or a built-in one. */
export const ruleReferenceSchema = z.strictObject({
  /** The id of an author rule's identity row, or `builtin:…` for a generated rule. */
  id: z.string().min(1),
  /** `null` for a built-in rule, which is generated and has no revisions. */
  revision: z.int().min(1).nullable(),
});
export type RuleReference = z.infer<typeof ruleReferenceSchema>;

/** A group of events whose rules cannot all hold (plan 7.2, 7.5 step 5). */
export const contradictionSchema = z.strictObject({
  groupId: z.string().min(1),
  eventIds: z.array(idSchema),
  rules: z.array(ruleReferenceSchema),
  /** An actual incompatible chain, as stored explanations are. Not necessarily the smallest. */
  chain: derivationSchema,
  message: z.string(),
});
export type Contradiction = z.infer<typeof contradictionSchema>;

/**
 * What the workspace check found (plan 7.2): `consistent` (everything can hold), `contradiction`
 * (listed in `contradictions`), or `invalid` (the data stops a release before the engine can
 * run; listed in `problems`). `pendingRuleIds` are the rules whose dates are saved as text but
 * not normalized yet: they are inactive and block nothing. Only `contradiction` leaves
 * `contradictions` non-empty, and only `invalid` leaves `problems` non-empty.
 */
export const checkStatusSchema = z.enum(['consistent', 'contradiction', 'invalid']);
export type CheckStatus = z.infer<typeof checkStatusSchema>;

export const checkResponseSchema = z.strictObject({
  status: checkStatusSchema,
  problems: z.array(validationProblemSchema),
  contradictions: z.array(contradictionSchema),
  pendingRuleIds: z.array(idSchema),
});
export type CheckResponse = z.infer<typeof checkResponseSchema>;

/** `GET /author/session`: answered only to the signed-in author, so the page can show author buttons. */
export const authorSessionResponseSchema = z.strictObject({ author: z.literal(true) });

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

// Edits -----------------------------------------------------------------------------------------

/** What a save wrote. */
export const editSavedSchema = z.strictObject({
  edit: z.strictObject({
    editId: idSchema,
    changedRecords: z.array(changedRecordSchema),
    readinessChanges: z.array(readinessChangeSchema),
  }),
});
export type EditSaved = z.infer<typeof editSavedSchema>;

/**
 * `POST /author/edits?eventId=&entityId=`: with an event named, the answer also holds its bounds
 * (an editor that shows the event's dates asks, so it does not ask again after the save). Parsed,
 * it is the bounds query, or `undefined` when none was named.
 */
export const editQuerySchema = z.union([
  boundsQuerySchema,
  z.strictObject({}).transform(() => undefined),
]);
export type EditQuery = z.infer<typeof editQuerySchema>;

/**
 * `POST /author/edits`: what the save wrote, and the workspace check after it. When the request
 * named an event (`editQuerySchema`), also what the rules solve that event to, from the same
 * plan as the check.
 */
export const editResponseSchema = editSavedSchema.extend({
  check: checkResponseSchema,
  bounds: boundsResponseSchema.optional(),
});
export type EditResponse = z.infer<typeof editResponseSchema>;

/**
 * `POST /author/entities/{id}/delete`: the entity and its lifespan event are gone for good, and
 * this is the workspace check after that.
 */
export const deleteEntityResponseSchema = z.strictObject({ check: checkResponseSchema });
export type DeleteEntityResponse = z.infer<typeof deleteEntityResponseSchema>;

// Publishing (plan 7.5) -------------------------------------------------------------------------

/** `POST /author/releases`. */
export const publishRequestSchema = z.strictObject({ notes: z.string().nullish() });
export type PublishRequest = z.infer<typeof publishRequestSchema>;

/** Something the author should know about a publish that went through. */
export const publishWarningSchema = z.discriminatedUnion('code', [
  z.strictObject({
    code: z.literal('normalization_pending'),
    ruleId: idSchema,
    message: z.string(),
  }),
  z.strictObject({ code: z.literal('cache_purge_failed'), message: z.string() }),
]);
export type PublishWarning = z.infer<typeof publishWarningSchema>;

/** What an operation recorded: a plain object of measurements and details. */
export const operationReportSchema = z.record(z.string(), z.unknown());

export const publishFailureReasonSchema = z.enum([
  'resource_limit',
  'stale_parent',
  'processing_error',
]);
export type PublishFailureReason = z.infer<typeof publishFailureReasonSchema>;

/**
 * How a publish ended. Every expected ending is an answer, not an error: `published` (live as
 * release `number`), `blocked` (the author's data stops it, with the problems or the
 * contradictions), or `failed` (nothing is wrong with the data; the live release stays).
 */
export const publishResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({
    status: z.literal('published'),
    operationId: idSchema,
    releaseId: idSchema,
    number: z.int().min(1),
    warnings: z.array(publishWarningSchema),
  }),
  z.discriminatedUnion('reason', [
    z.strictObject({
      status: z.literal('blocked'),
      operationId: idSchema,
      reason: z.literal('validation'),
      problems: z.array(validationProblemSchema),
    }),
    z.strictObject({
      status: z.literal('blocked'),
      operationId: idSchema,
      reason: z.literal('contradiction'),
      problems: z.array(contradictionSchema),
    }),
  ]),
  z.strictObject({
    status: z.literal('failed'),
    operationId: idSchema,
    reason: publishFailureReasonSchema,
    message: z.string(),
    report: operationReportSchema,
  }),
]);
export type PublishResponse = z.infer<typeof publishResponseSchema>;

/** `GET /author/operations/{id}`: how far a publish got, or why it stopped. */
export const publishOperationResponseSchema = z.strictObject({
  id: idSchema,
  kind: z.literal('publish'),
  status: z.enum(['running', 'succeeded', 'blocked', 'failed']),
  failureReason: z
    .enum(['contradiction', 'validation', 'resource_limit', 'processing_error', 'stale_parent'])
    .nullable(),
  report: operationReportSchema,
  startedAt: z.iso.datetime({ offset: true }),
  finishedAt: z.iso.datetime({ offset: true }).nullable(),
  /** The release the publish made live, once it succeeded. */
  releaseId: idSchema.nullable(),
  /** The live release when the publish started. */
  parentReleaseId: idSchema.nullable(),
  notes: z.string().nullable(),
});
export type PublishOperationResponse = z.infer<typeof publishOperationResponseSchema>;

/** One published release of the history (plan 9.5), as the author's release list shows it. */
export const releaseSummarySchema = z.strictObject({
  id: idSchema,
  number: z.int().min(1),
  notes: z.string().nullable(),
  publishedAt: z.iso.datetime({ offset: true }),
});
export type ReleaseSummary = z.infer<typeof releaseSummarySchema>;

/**
 * What `GET /author/releases/{number}/verify` found (M48, docs/operations.md): whether the
 * release can be rebuilt exactly from what the database holds. A problem is reported here with
 * a 200, never thrown as a failure of the request.
 *
 * - `unreadable`: a pinned record is missing or does not read as its model.
 * - `engine`: the engine refused the pinned input or crashed (this is a fault of the app, never
 *   a contradiction in the author's data: a published release has none).
 * - `engine_version`: the release was built by another version of the compiler, normalizer or
 *   solver than the running one, so an exact rebuild is not possible with this build.
 * - `result_missing`: no stored result for a recomputed group; `result_unlinked`: the result
 *   exists but the release does not link it; `result_unexpected`: the release links a result no
 *   recomputed group matches.
 * - `bounds`: a stored window differs from the recomputed one. `graph`: the stored graph is
 *   missing from Storage or differs from the recomputed one.
 */
export const VERIFY_MISMATCH_KINDS = [
  'unreadable',
  'engine',
  'engine_version',
  'result_missing',
  'result_unlinked',
  'result_unexpected',
  'bounds',
  'graph',
] as const;

export const releaseVerificationSchema = z.strictObject({
  release: z.int().min(1),
  /** The groups of connected events that were recompiled and solved. */
  groups: z.int().min(0),
  /** True when nothing below was found. */
  reproduced: z.boolean(),
  mismatches: z.array(z.strictObject({ kind: z.enum(VERIFY_MISMATCH_KINDS), message: z.string() })),
  /** Files the release holds that the database or Storage does not. */
  missingAssets: z.array(
    z.strictObject({
      assetId: idSchema,
      reason: z.enum(['no_record', 'not_verified', 'no_file']),
    }),
  ),
});
export type ReleaseVerification = z.infer<typeof releaseVerificationSchema>;

/** `GET /author/releases`: the published releases, newest first. */
export const releasesResponseSchema = z.strictObject({ releases: z.array(releaseSummarySchema) });
export type ReleasesResponse = z.infer<typeof releasesResponseSchema>;
