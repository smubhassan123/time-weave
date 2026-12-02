import { z } from 'zod';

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

/** Whether an event falls inside a period. */
export const membershipAnswerSchema = z.enum(['definitely', 'possibly', 'not']);
export type MembershipAnswer = z.infer<typeof membershipAnswerSchema>;
