import 'server-only';

import type { DateWords } from '@/shared/calendar';
import { fillTemplate, plural } from '@/shared/helpers';
import type { AgeWords, EventTiming, HowWeKnowClaim, RoleTimingProperty } from '@/shared/model';
import { strings } from '@/shared/strings';

/** One part of the entity the event is read as, with what its role says about the life. */
export interface PartOfRole {
  readonly roleLabel: string;
  readonly timingProperty: RoleTimingProperty;
  /** Whether the part's implied rule applies; the author can switch it off (plan 2.4). */
  readonly impliedRulesEnabled: boolean;
}

export interface HowWeKnowInput {
  readonly timing: EventTiming;
  readonly dates: DateWords | null;
  /** The distinct rules of the author that the event's bounds rest on. */
  readonly datingRules: number;
  /** The entity read as and its parts; `null` when the event is read as everyone. */
  readonly perspective: { readonly name: string; readonly parts: readonly PartOfRole[] } | null;
  readonly age: AgeWords | null;
}

/**
 * The claims behind what the page shows, built from what is stored and nothing else: the date
 * and where it comes from, what a part in the event says about the life (only for a role whose
 * implied rule applies, and nothing for a role with no timing property), and the age when one
 * is shown.
 */
export function howWeKnowClaims(input: HowWeKnowInput): HowWeKnowClaim[] {
  const words = strings.reading.how;
  const { timing, perspective } = input;
  const origin =
    timing.status === 'unbounded'
      ? words.undated
      : timing.basis === 'source'
        ? words.source
        : words.inferred;
  const rules = input.datingRules === 0 ? '' : ` ${plural(input.datingRules, words.rules)}`;
  const claims: HowWeKnowClaim[] = [
    { kind: 'date', dates: input.dates, basis: `${origin}${rules}` },
  ];

  if (perspective !== null) {
    const byProperty = new Map<Exclude<RoleTimingProperty, 'none'>, string[]>();
    for (const part of perspective.parts) {
      if (part.timingProperty !== 'none' && part.impliedRulesEnabled) {
        byProperty.set(part.timingProperty, [
          ...(byProperty.get(part.timingProperty) ?? []),
          part.roleLabel,
        ]);
      }
    }
    for (const [property, roleLabels] of byProperty) {
      const presence = words.presence[property];
      claims.push({
        kind: 'text',
        text: fillTemplate(presence.claim, { name: perspective.name }),
        basis: fillTemplate(presence.basis, { role: roleLabels.join(' and ') }),
      });
    }
  }
  if (input.age !== null) {
    claims.push({ kind: 'age', age: input.age, basis: words.ageBasis });
  }
  return claims;
}
