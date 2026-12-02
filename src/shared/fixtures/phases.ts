import { durationEvent, end, momentaryEvent, range, rule, start, windowOf } from './build';
import {
  datedRule,
  HIJRI_12_RABI_I_11,
  HIJRI_17_RAMADAN_2,
  HIJRI_RABI_I_1,
  HIJRI_RABI_II_1,
  JULIAN_YEAR_610,
  JULIAN_YEAR_615,
  JULIAN_YEAR_622,
} from './dates';
import { fixtureIds } from './ids';
import type { Fixture } from './types';

const id = fixtureIds(32);
const REVELATION = id(10);
const HIJRA = id(11);
const DEATH = id(12);
const MECCAN = id(13);
const MEDINAN = id(14);
const ERA = id(15);
const ABYSSINIA = id(16);
const STRADDLER = id(17);
const BADR = id(18);

// Hand-derived (see `dates.ts`). 610 CE, 11 AH.
const REV_LOWER = '-42917212800';
const REV_UPPER = '-42885676800';
const DEATH_LOWER = '-42209510400';
const DEATH_UPPER = '-42209078400';
// The Hijra arrives in Rabīʿ I 1 AH `[-42516662400, -42513724800)` and lasts 1 to 30 days, so
// it starts in `[arrival lower - 30 days, arrival upper - 1 day)`.
const ARRIVAL_LOWER = '-42516662400';
const ARRIVAL_UPPER = '-42513724800';
const START_LOWER = '-42519254400';
const START_UPPER = '-42513811200';
// After the edit it arrives in Rabīʿ II 1 AH `[-42514070400, -42511219200)`.
const MOVED_ARRIVAL_LOWER = '-42514070400';
const MOVED_ARRIVAL_UPPER = '-42511219200';
const MOVED_START_LOWER = '-42516662400';
const MOVED_START_UPPER = '-42511305600';

/**
 * Plan 3.2. None of the three periods has a date of its own: the Meccan phase runs from the
 * beginning of revelation to the Hijra's start, the Medinan phase from the Hijra's arrival to
 * the death of the Prophet, and the Prophetic era contains both. Three further events have
 * dates but no rule tying them to the periods; whether each is in a period is worked out.
 * Dates are illustrative.
 */
export const phases: Fixture = {
  id: 'worked-phases',
  title: 'The Meccan and Medinan phases are defined by rules and follow the Hijra',
  plan: '3.2, 2.3, 9.4',
  input: {
    entities: [],
    events: [
      momentaryEvent(REVELATION, 'Beginning of revelation'),
      durationEvent(HIJRA, 'The Hijra'),
      momentaryEvent(DEATH, 'Death of the Prophet'),
      durationEvent(MECCAN, 'Meccan phase', 'period'),
      durationEvent(MEDINAN, 'Medinan phase', 'period'),
      durationEvent(ERA, 'Prophetic era', 'period'),
      momentaryEvent(ABYSSINIA, 'Migration to Abyssinia'),
      momentaryEvent(STRADDLER, 'An event somewhere in 622 CE'),
      momentaryEvent(BADR, 'Battle of Badr'),
    ],
    participations: [],
    rules: [
      datedRule(id(21), { eventId: REVELATION }, JULIAN_YEAR_610),
      datedRule(id(22), end(HIJRA), HIJRI_RABI_I_1),
      rule(id(23), { kind: 'duration', x: HIJRA, elapsed: { unit: 'days', min: '1', max: '30' } }),
      datedRule(id(24), { eventId: DEATH }, HIJRI_12_RABI_I_11),
      // Meccan: starts with the revelation, ends when the Hijra starts.
      rule(id(25), { kind: 'same_time', x: REVELATION, y: MECCAN }),
      rule(id(26), { kind: 'meets', x: MECCAN, y: HIJRA }),
      // Medinan: starts when the Hijra ends (arrival), ends at the death of the Prophet.
      rule(id(27), { kind: 'meets', x: HIJRA, y: MEDINAN }),
      rule(id(28), { kind: 'meets', x: MEDINAN, y: DEATH }),
      rule(id(29), { kind: 'contained_in', x: MECCAN, y: ERA }),
      rule(id(30), { kind: 'contained_in', x: MEDINAN, y: ERA }),
      datedRule(id(31), { eventId: ABYSSINIA }, JULIAN_YEAR_615),
      datedRule(id(32), { eventId: STRADDLER }, JULIAN_YEAR_622),
      datedRule(id(33), { eventId: BADR }, HIJRI_17_RAMADAN_2),
    ],
  },
  expected: {
    consistent: true,
    windows: [
      windowOf(start(MECCAN), range(REV_LOWER, REV_UPPER)),
      windowOf(end(MECCAN), range(START_LOWER, START_UPPER)),
      windowOf(start(MEDINAN), range(ARRIVAL_LOWER, ARRIVAL_UPPER)),
      windowOf(end(MEDINAN), range(DEATH_LOWER, DEATH_UPPER)),
      // The era starts at or before the revelation and ends at or after the death: no date of
      // its own, one open side each, and each bound as far as the periods inside it go.
      windowOf(start(ERA), range(null, REV_UPPER, '()')),
      windowOf(end(ERA), range(DEATH_LOWER, null)),
    ],
    order: [
      { a: end(MECCAN), b: start(HIJRA), answer: 'same_time' },
      { a: end(HIJRA), b: start(MEDINAN), answer: 'same_time' },
      // The Hijra has duration, so the Meccan phase ends strictly before the Medinan one starts.
      { a: end(MECCAN), b: start(MEDINAN), answer: 'before' },
    ],
    periodMembership: [
      { eventId: ABYSSINIA, periodEventId: MECCAN, answer: 'definitely' },
      { eventId: ABYSSINIA, periodEventId: MEDINAN, answer: 'not' },
      { eventId: ABYSSINIA, periodEventId: ERA, answer: 'definitely' },
      // A window of the whole of 622 CE straddles the boundary, so it is possibly in either phase.
      { eventId: STRADDLER, periodEventId: MECCAN, answer: 'possibly' },
      { eventId: STRADDLER, periodEventId: MEDINAN, answer: 'possibly' },
      { eventId: STRADDLER, periodEventId: ERA, answer: 'definitely' },
      { eventId: BADR, periodEventId: MECCAN, answer: 'not' },
      { eventId: BADR, periodEventId: MEDINAN, answer: 'definitely' },
      { eventId: BADR, periodEventId: ERA, answer: 'definitely' },
    ],
  },
  afterEdit: {
    title: 'The Hijra is moved: it now arrives in Rabīʿ II 1 AH, and no period is edited',
    replaceRules: [datedRule(id(22), end(HIJRA), HIJRI_RABI_II_1)],
    expected: {
      consistent: true,
      windows: [
        windowOf(start(MECCAN), range(REV_LOWER, REV_UPPER)),
        windowOf(end(MECCAN), range(MOVED_START_LOWER, MOVED_START_UPPER)),
        windowOf(start(MEDINAN), range(MOVED_ARRIVAL_LOWER, MOVED_ARRIVAL_UPPER)),
        windowOf(end(MEDINAN), range(DEATH_LOWER, DEATH_UPPER)),
      ],
      periodMembership: [
        { eventId: STRADDLER, periodEventId: MECCAN, answer: 'possibly' },
        { eventId: STRADDLER, periodEventId: MEDINAN, answer: 'possibly' },
      ],
    },
  },
};
