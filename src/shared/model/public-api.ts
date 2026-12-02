import { z } from 'zod';

import { boundKindSchema, numrangeBoundsSchema } from './bounds';
import { displayClassSchema, eventKindSchema } from './content';
import { orderAnswerSchema } from './engine-answers';
import { entityTypeSchema, idSchema, nonBlankSchema, roleKeySchema } from './primitives';

/**
 * Public read responses (plan 9.5), built from reusable parts. Every object is strict, so a
 * field the plan rules out is rejected: there is no `displayDate` in timing (plan 9.5), and a
 * comparison carries participation headlines, never narratives.
 *
 * Only the comparison and current-release responses are defined here. The other routes (event
 * detail, participants page, entity, cross-section, order, paths, unplaced, search) compose
 * these parts in M32 and M33.
 */

/** The display calendars a reader can choose (plan 5.2): Hijri (AH) and CE. */
export const displayCalendarSchema = z.enum(['hijri', 'ce']);

/** Where the bounds come from: the author's own date rules, or inferred by the engine (plan 5.4). */
export const timingBasisSchema = z.enum(['source', 'inferred']);

/** `status` classifies the event's endpoints with the bound kinds of ADR 0003. */
export const eventTimingSchema = z.strictObject({
  start: numrangeBoundsSchema,
  end: numrangeBoundsSchema,
  status: boundKindSchema,
  basis: timingBasisSchema,
  explanationId: nonBlankSchema.nullable(),
});
export type EventTiming = z.infer<typeof eventTimingSchema>;

export const laneSchema = z.strictObject({
  entityId: idSchema,
  type: entityTypeSchema,
  lifespanEventId: idSchema,
});
export type Lane = z.infer<typeof laneSchema>;

/** A participation as a lane mark and participant list show it: role and headline, no narrative. */
export const participationSummarySchema = z.strictObject({
  entityId: idSchema,
  eventId: idSchema,
  role: roleKeySchema,
  roleLabel: nonBlankSchema,
  headline: z.string().nullable(),
});
export type ParticipationSummary = z.infer<typeof participationSummarySchema>;

const comparisonEventSchema = z.strictObject({
  id: idSchema,
  title: nonBlankSchema,
  kind: eventKindSchema,
  displayClass: displayClassSchema,
  timing: eventTimingSchema,
});

export const comparisonResponseSchema = z.strictObject({
  release: idSchema,
  axis: z.strictObject({
    unit: z.literal('second'),
    policyVersion: nonBlankSchema,
    displayCalendars: z.array(displayCalendarSchema).min(1),
  }),
  lanes: z.array(laneSchema),
  events: z.array(comparisonEventSchema),
  participations: z.array(participationSummarySchema),
  periods: z.array(z.strictObject({ id: idSchema, eventId: idSchema })),
  orderSummary: z.record(nonBlankSchema, orderAnswerSchema),
  nextCursor: nonBlankSchema.nullable(),
});
export type ComparisonResponse = z.infer<typeof comparisonResponseSchema>;

export const currentReleaseResponseSchema = z.strictObject({ release: idSchema });
export type CurrentReleaseResponse = z.infer<typeof currentReleaseResponseSchema>;
