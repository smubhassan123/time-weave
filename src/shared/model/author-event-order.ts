import { z } from 'zod';

import { workspaceTargetSchema } from './author-overview';
import { roleTimingPropertySchema } from './content';
import { orderAnswerSchema } from './engine-answers';
import { idSchema } from './primitives';
import { timingRuleSchema } from './rules';

/**
 * What the event editor's "How its order was worked out" reads (M81): how the engine placed one
 * event against the events near it, and the rules that decide each answer. `src/server/author`
 * builds it from the plan of the live check, and the editor words the rules, so the two sides
 * share one shape.
 */

/** `GET /author/event-order?eventId=`: the event whose order is wanted. */
export const eventOrderQuerySchema = z.strictObject({ eventId: idSchema });
export type EventOrderQuery = z.infer<typeof eventOrderQuerySchema>;

/** The roles' timing properties that make a rule (`none` makes none). */
const impliedPropertySchema = roleTimingPropertySchema.exclude(['none']);

/**
 * One rule of a deciding chain, with what the editor needs to word it and to link to where it is
 * edited (`editor`): an author rule, with `subjectEventId` the event whose editor shows it (the
 * open event when the rule names it); a rule that follows from taking part in an event; or one of
 * the two rules every event has. The rule that an elapsed-year rule's envelope came from is the
 * author rule itself.
 */
export const orderRuleSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('author'),
    ruleId: idSchema,
    rule: timingRuleSchema,
    subjectEventId: idSchema,
    editor: workspaceTargetSchema,
  }),
  z.strictObject({
    kind: z.literal('implied'),
    participationId: idSchema,
    entityName: z.string(),
    eventTitle: z.string(),
    property: impliedPropertySchema,
    editor: workspaceTargetSchema,
  }),
  z.strictObject({ kind: z.literal('momentary'), eventTitle: z.string() }),
  z.strictObject({ kind: z.literal('positive'), eventTitle: z.string() }),
]);
export type OrderRule = z.infer<typeof orderRuleSchema>;

/**
 * How the start of the open event stands to the start of one event near it. `rules` are the
 * distinct rules of the chain that proves it, in the order of the chain, and are empty when the
 * rules do not decide it (`unknown`), which is never filled in by a guess (plan 1.5).
 */
export const relatedEventOrderSchema = z.strictObject({
  eventId: idSchema,
  title: z.string(),
  editor: workspaceTargetSchema,
  answer: orderAnswerSchema,
  /** The plain-language statement of the answer, as the reading page words it. */
  detail: z.string(),
  rules: z.array(orderRuleSchema),
});
export type RelatedEventOrder = z.infer<typeof relatedEventOrderSchema>;

/**
 * `available`: the events near it, which may be none; `draft`: the event is not part of the next
 * release; `unavailable`: the check found problems or a contradiction, so nothing is solved.
 */
export const eventOrderResponseSchema = z.discriminatedUnion('status', [
  z.strictObject({ status: z.literal('available'), related: z.array(relatedEventOrderSchema) }),
  z.strictObject({ status: z.literal('draft') }),
  z.strictObject({
    status: z.literal('unavailable'),
    reason: z.enum(['validation', 'contradiction']),
  }),
]);
export type EventOrderResponse = z.infer<typeof eventOrderResponseSchema>;
