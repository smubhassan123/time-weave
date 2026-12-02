import { z } from 'zod';

import { decimalStringSchema } from './bounds';

/**
 * The words the timing engine answers in (plan 8.5, 9.3, 9.4). The engine's own results and the
 * public responses that carry them (`orderSummary`, the cross-section) use these one vocabulary.
 *
 * An event timing's `status` is a bound kind (`boundKindSchema`) and its `basis` is
 * `source | inferred` (`timingBasisSchema`); those stay as they are and are not engine answers.
 */

/** How two points compare. `before` and `after` are strict; `unknown` is never guessed. */
export const orderAnswerSchema = z.enum(['before', 'after', 'same_time', 'unknown']);
export type OrderAnswer = z.infer<typeof orderAnswerSchema>;

/** The status of one life at a cursor. `possibly` comes with what is known. */
export const crossSectionStatusSchema = z.enum([
  'alive',
  'not_yet_born',
  'deceased',
  'begins_during',
  'ends_during',
  'possibly',
]);
export type CrossSectionStatus = z.infer<typeof crossSectionStatusSchema>;

/**
 * What is entailed about one life at the cursor (plan 9.3), which is what a `possibly` status
 * rests on. A death side is `null` for an ongoing entity, which has no death point.
 */
export const crossSectionKnownSchema = z.strictObject({
  /** `birth <= E.start`. */
  bornByStart: z.boolean(),
  /** `E.end < birth`. */
  bornAfterEnd: z.boolean(),
  /** `E.start <= death`. */
  aliveAtStart: z.boolean().nullable(),
  /** `death < E.start`. */
  diedBeforeStart: z.boolean().nullable(),
});
export type CrossSectionKnown = z.infer<typeof crossSectionKnownSchema>;

/** Whether an event falls inside a period. */
export const membershipAnswerSchema = z.enum(['definitely', 'possibly', 'not']);
export type MembershipAnswer = z.infer<typeof membershipAnswerSchema>;

/**
 * One edge of a derivation: the rule `ruleId` (a rule-version id, or `builtin:<name>:<id>` for a
 * built-in rule) says `to - from <= value`, or `<` when `strict` (plan 8.2). `from` and `to` are
 * point ids (`<eventId>:start`, `<eventId>:end`) or `origin`, the fixed calendar origin.
 * Explanations store only references like these, never text (plan 8.6, ADR 0002).
 */
export const derivationStepSchema = z.strictObject({
  from: z.string().min(1),
  to: z.string().min(1),
  ruleId: z.string().min(1),
  value: decimalStringSchema,
  strict: z.boolean(),
});
export type DerivationStep = z.infer<typeof derivationStepSchema>;

/**
 * The proof of a bound, an entailment, or a conflict: a chain of steps, each starting where the
 * one before ended, and the distinct rules it uses, sorted. The steps' values add up to the bound
 * (`strict` counts as one more strict step). For a conflict the chain is a cycle that adds up to
 * a negative weight, so no assignment satisfies it. It is not necessarily the shortest chain.
 */
export const derivationSchema = z.strictObject({
  steps: z.array(derivationStepSchema),
  ruleIds: z.array(z.string().min(1)),
});
export type Derivation = z.infer<typeof derivationSchema>;
