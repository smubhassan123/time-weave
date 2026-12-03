import 'server-only';

import { assertNever, fillTemplate } from '@/shared/helpers';
import type { OrderAnswer, OrderWords } from '@/shared/model';
import { strings } from '@/shared/strings';

/**
 * The plain-language answer to "before or after?" (plan 2.9, 8.5). `answer` is the engine's order
 * of the start of `event` against the start of `other`, so `before` means `other` comes after.
 * An answer the rules do not decide says so and never guesses (invariants 1 and 11).
 */
export function orderAnswerText(
  answer: OrderAnswer,
  titles: { readonly event: string; readonly other: string },
): OrderWords {
  const words = strings.reading.order;
  const pick = (chosen: OrderWords): OrderWords => ({
    head: fillTemplate(chosen.head, titles),
    detail: fillTemplate(chosen.detail, titles),
  });
  switch (answer) {
    case 'before':
      return pick(words.after);
    case 'after':
      return pick(words.before);
    case 'same_time':
      return pick(words.sameTime);
    case 'unknown':
      return pick(words.unknown);
    default:
      return assertNever(answer);
  }
}
