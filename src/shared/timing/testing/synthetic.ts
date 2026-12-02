import type {
  CompileEntity,
  CompileEvent,
  CompileInput,
  CompileParticipation,
  CompileRule,
} from '../types';

import { ROLES } from './input';
import { before, endpointDateAt, gap, ref } from './rules';

/**
 * A deterministic, consistent dataset shaped like the real one (plan 8.4): entities with
 * lifespans, participations with implied roles, before and gap rules, and some dated events. One
 * hidden timeline is satisfied by every rule, so the compile is always consistent. The
 * participations join most events into one dominant group.
 *
 * Event `ev-<i>` happens at day `10 * i` (a duration lasts 5 days, a momentary event none), and
 * entity `ent-<k>` lives from the start of the event it begins in to the end of the one it ends in.
 */

const DAY = 86_400;

export interface SyntheticSize {
  /** All events, including one lifespan per entity. */
  readonly events: number;
  readonly entities: number;
}

/** xorshift32: the same numbers on every run and platform. */
function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state % below;
  };
}

const pad = (n: number, width = 4): string => String(n).padStart(width, '0');
export const eventId = (i: number): string => `ev-${pad(i)}`;
const entityId = (k: number): string => `ent-${pad(k, 3)}`;
const lifespanId = (k: number): string => `life-${pad(k, 3)}`;

const day = (days: number): string => String(days * DAY);
/** A closed window of `slack` days either side of day `days`. */
const around = (days: number, slack: number) => ({
  lower: day(days - slack),
  lowerInclusive: true,
  upper: day(days + slack),
  upperInclusive: true,
});

export function syntheticInput({
  events: total,
  entities: entityCount,
}: SyntheticSize): CompileInput {
  const next = random(2_463_534_242);
  const timeline = total - entityCount;
  const isDuration = (i: number): boolean => i % 3 === 0;

  const events: CompileEvent[] = [
    ...Array.from({ length: timeline }, (_, i) => ({
      id: eventId(i),
      kind: isDuration(i) ? ('duration' as const) : ('momentary' as const),
    })),
    ...Array.from({ length: entityCount }, (_, k) => ({
      id: lifespanId(k),
      kind: 'duration' as const,
    })),
  ];
  const entities: CompileEntity[] = Array.from({ length: entityCount }, (_, k) => ({
    id: entityId(k),
    lifespanEventId: lifespanId(k),
    isOngoing: false,
  }));

  // Each entity begins in one event and ends in a later one.
  const lives = entities.map(() => {
    const born = next(timeline - 30);
    return { born, died: born + 20 + next(timeline - born - 20) };
  });
  const participations: CompileParticipation[] = [];
  for (let i = 0; i < timeline; i += 1) {
    const taking = new Set<number>(Array.from({ length: 1 + next(3) }, () => next(entityCount)));
    lives.forEach((life, k) => {
      if (life.born === i || life.died === i) {
        taking.add(k);
      }
    });
    for (const k of [...taking].sort((a, b) => a - b)) {
      const life = lives[k];
      if (life === undefined) {
        continue;
      }
      const roleKey =
        life.born === i
          ? 'begins'
          : life.died === i
            ? 'ends'
            : i > life.born && i < life.died
              ? 'exists'
              : i > life.died
                ? 'after'
                : 'none';
      participations.push({
        id: `pt-${pad(i)}-${pad(k, 3)}`,
        entityId: entityId(k),
        eventId: eventId(i),
        roleKey,
        impliedRulesEnabled: true,
      });
    }
  }

  const rules: CompileRule[] = [];
  const add = (id: string, rule: CompileRule['rule']) => rules.push({ id, rule });
  for (let i = 0; i < timeline; i += 1) {
    const later = i + 1 + next(5);
    const hasLater = later < timeline;
    if (hasLater && next(2) === 0) {
      add(`before-${pad(i)}`, before(eventId(i), eventId(later)));
    }
    if (hasLater && next(7) === 0) {
      add(`gap-${pad(i)}`, gap(eventId(i), eventId(later), { unit: 'days', min: '1', max: null }));
    }
    if (i % 10 === 0) {
      add(`date-${pad(i)}`, endpointDateAt(ref(eventId(i), 'start'), around(10 * i, 1)));
    }
  }
  lives.forEach((life, k) => {
    if (k % 2 === 0) {
      add(
        `born-${pad(k, 3)}`,
        endpointDateAt(ref(lifespanId(k), 'start'), around(10 * life.born, 1)),
      );
    }
  });
  return { events, entities, roles: ROLES, participations, rules };
}
