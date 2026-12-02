import { causeOf, durationEvent, end, participation, range, start, windowOf } from './build';
import { abuBakr, ali, castOf, hamzah, prophet } from './cast';
import {
  datedRule,
  HIJRI_SHAWWAL_3,
  JULIAN_BETWEEN_572_574,
  JULIAN_BETWEEN_599_601,
  JULIAN_YEAR_568,
  JULIAN_YEAR_570,
} from './dates';
import { fixtureIds } from './ids';
import type { Fixture } from './types';

const id = fixtureIds(33);
const UHUD = id(10);

// Hand-derived from Shawwāl 3 AH = [-42437520000, -42434668800) (see `dates.ts`).
const MONTH_LOWER = '-42437520000';
const MONTH_UPPER = '-42434668800';

const { entities, lifespans } = castOf(prophet, abuBakr, ali, hamzah);

/**
 * Plan 3.3. The battle is in Shawwāl 3 AH, Abu Bakr was born within 572 to 574 CE, ʿAlī within
 * 599 to 601 CE, and Ḥamzah's role is *martyred* (`ends_in_event`). The Prophet and Ḥamzah get
 * birth years so their ages and status come from the author's rules. Dates are illustrative.
 *
 * An age at Uḥud is `Uḥud.start - birth`. With the battle start in `[M1, M2)` and a birth in
 * `[B1, B2)` it lies in `(M1 - B2, M2 - B1)`, both ends excluded because `B2` and `M2` are.
 */
export const uhud: Fixture = {
  id: 'worked-uhud',
  title: 'Life at the Battle of Uḥud: status from order, ages from difference bounds',
  plan: '3.3, 9.3, 8.5',
  input: {
    entities,
    events: [...lifespans, durationEvent(UHUD, 'Battle of Uḥud')],
    participations: [
      participation(prophet.entity.id, UHUD, 'commander'),
      participation(abuBakr.entity.id, UHUD, 'combatant'),
      participation(ali.entity.id, UHUD, 'combatant'),
      participation(hamzah.entity.id, UHUD, 'martyred'),
    ],
    rules: [
      datedRule(id(21), start(UHUD), HIJRI_SHAWWAL_3),
      datedRule(id(22), end(UHUD), HIJRI_SHAWWAL_3),
      datedRule(id(23), start(prophet.lifespan.id), JULIAN_YEAR_570),
      datedRule(id(24), start(abuBakr.lifespan.id), JULIAN_BETWEEN_572_574),
      datedRule(id(25), start(ali.lifespan.id), JULIAN_BETWEEN_599_601),
      datedRule(id(26), start(hamzah.lifespan.id), JULIAN_YEAR_568),
    ],
  },
  expected: {
    consistent: true,
    windows: [
      windowOf(start(UHUD), range(MONTH_LOWER, MONTH_UPPER)),
      windowOf(end(UHUD), range(MONTH_LOWER, MONTH_UPPER, '()')),
      // Martyred: the death is within the battle, `Uḥud.start <= death <= Uḥud.end`.
      windowOf(end(hamzah.lifespan.id), range(MONTH_LOWER, MONTH_UPPER)),
      // The others took part, so died at or after the battle started; nothing bounds it above.
      windowOf(end(abuBakr.lifespan.id), range(MONTH_LOWER, null)),
      windowOf(end(ali.lifespan.id), range(MONTH_LOWER, null)),
      windowOf(end(prophet.lifespan.id), range(MONTH_LOWER, null)),
      windowOf(start(abuBakr.lifespan.id), JULIAN_BETWEEN_572_574.window),
      windowOf(start(ali.lifespan.id), JULIAN_BETWEEN_599_601.window),
    ],
    entailments: [
      {
        a: start(UHUD),
        b: end(hamzah.lifespan.id),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [{ entityId: hamzah.entity.id, eventId: UHUD, roleKey: 'martyred' }],
          builtIn: ['implied_participation'],
        }),
      },
      {
        a: end(hamzah.lifespan.id),
        b: end(UHUD),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [{ entityId: hamzah.entity.id, eventId: UHUD, roleKey: 'martyred' }],
          builtIn: ['implied_participation'],
        }),
      },
    ],
    crossSection: {
      cursorEventId: UHUD,
      entries: [
        {
          entityId: prophet.entity.id,
          status: 'alive',
          age: range('1710460800', '1744848000', '()'),
          ageSolarYears: { min: 54, max: 55 },
          roles: ['commander'],
        },
        {
          entityId: abuBakr.entity.id,
          status: 'alive',
          age: range('1584230400', '1681776000', '()'),
          // "Between about 50 and 53" in the plan.
          ageSolarYears: { min: 50, max: 53 },
          roles: ['combatant'],
        },
        {
          entityId: ali.entity.id,
          status: 'alive',
          age: range('732153600', '829699200', '()'),
          // "Between about 23 and 26" in the plan.
          ageSolarYears: { min: 23, max: 26 },
          roles: ['combatant'],
        },
        {
          // Alive at the start, dies during the event.
          entityId: hamzah.entity.id,
          status: 'ends_during',
          age: range('1773532800', '1808006400', '()'),
          ageSolarYears: { min: 56, max: 57 },
          roles: ['martyred'],
        },
      ],
    },
  },
};
