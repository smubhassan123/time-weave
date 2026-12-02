import {
  account,
  causeOf,
  durationEvent,
  end,
  participation,
  range,
  rule,
  start,
  windowOf,
} from './build';
import { abuBakr, ali, castOf, prophet } from './cast';
import { datedRule, HIJRI_17_RAMADAN_2 } from './dates';
import { fixtureIds } from './ids';
import type { Fixture } from './types';

const id = fixtureIds(31);
const BADR = id(10);
const DUELS = id(11);

// Hand-derived from 17 Ramaḍān 2 AH = [-42469401600, -42468969600) (see `dates.ts`).
const DAY_LOWER = '-42469401600';
const DAY_UPPER = '-42468969600';

const { entities, lifespans } = castOf(prophet, abuBakr, ali);

const PROPHET_HEADLINE = 'Commanded the Muslim army';
const ALI_HEADLINE = 'Fought in the battle';

/**
 * Plan 3.4 and 2.9. One event, *Battle of Badr*, read from two perspectives, with the opening
 * single combats as a separate event contained in it. The battle lasted within the day of
 * 17 Ramaḍān 2 AH, so both of its endpoints are in that day's window. Dates, headlines, and
 * narratives are illustrative.
 *
 * Edit: a rule that places the combats before the battle puts them outside it, which is a
 * contradiction (plan 14.1, "Sub-event split").
 */
export const badr: Fixture = {
  id: 'worked-badr',
  title: 'The Battle of Badr, read as the Prophet and as ʿAlī, with the opening single combats',
  plan: '3.4, 2.9',
  input: {
    entities,
    events: [
      ...lifespans,
      durationEvent(BADR, 'Battle of Badr'),
      durationEvent(DUELS, 'Opening single combats at Badr'),
    ],
    participations: [
      participation(prophet.entity.id, BADR, 'commander', {
        headline: PROPHET_HEADLINE,
        narrative: account('He drew up the lines and directed the army from the command shelter.'),
        editorialOrder: 1,
      }),
      participation(abuBakr.entity.id, BADR, 'companion', {
        headline: 'Stayed beside the Prophet at the command shelter',
        narrative: account('He stayed with the Prophet and kept watch over the shelter.'),
        editorialOrder: 2,
      }),
      participation(ali.entity.id, BADR, 'combatant', {
        headline: ALI_HEADLINE,
        narrative: account('He fought in the battle after the opening single combats.'),
        editorialOrder: 3,
      }),
      // His part in the duels has its own order, so it is a participation in the sub-event.
      participation(ali.entity.id, DUELS, 'combatant', {
        headline: 'Fought in the opening single combats',
        editorialOrder: 1,
      }),
    ],
    rules: [
      datedRule(id(21), start(BADR), HIJRI_17_RAMADAN_2),
      datedRule(id(22), end(BADR), HIJRI_17_RAMADAN_2),
      rule(id(23), { kind: 'contained_in', x: DUELS, y: BADR }),
    ],
  },
  expected: {
    consistent: true,
    windows: [
      // The end is after the start, which is at least the lower bound, so the end excludes it.
      windowOf(start(BADR), range(DAY_LOWER, DAY_UPPER)),
      windowOf(end(BADR), range(DAY_LOWER, DAY_UPPER, '()')),
      // Contained, so the combats are in the same window as the battle itself.
      windowOf(start(DUELS), range(DAY_LOWER, DAY_UPPER)),
      windowOf(end(DUELS), range(DAY_LOWER, DAY_UPPER, '()')),
      // Each took part in Badr, so was born before the battle ended and died after it started.
      windowOf(start(prophet.lifespan.id), range(null, DAY_UPPER, '()')),
      windowOf(end(prophet.lifespan.id), range(DAY_LOWER, null)),
      windowOf(start(abuBakr.lifespan.id), range(null, DAY_UPPER, '()')),
      windowOf(end(abuBakr.lifespan.id), range(DAY_LOWER, null)),
      windowOf(start(ali.lifespan.id), range(null, DAY_UPPER, '()')),
      windowOf(end(ali.lifespan.id), range(DAY_LOWER, null)),
    ],
    entailments: [
      {
        // ʿAlī was born before the battle ended because he took part (plan 8.6).
        a: start(ali.lifespan.id),
        b: end(BADR),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [{ entityId: ali.entity.id, eventId: BADR, roleKey: 'combatant' }],
          builtIn: ['implied_participation'],
        }),
      },
      {
        // Taking part only says he existed at some time during a battle that has duration.
        a: start(ali.lifespan.id),
        b: start(BADR),
        strict: false,
        entailed: false,
      },
      {
        a: start(BADR),
        b: end(ali.lifespan.id),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [{ entityId: ali.entity.id, eventId: BADR, roleKey: 'combatant' }],
          builtIn: ['implied_participation'],
        }),
      },
      {
        a: start(BADR),
        b: start(DUELS),
        strict: false,
        entailed: true,
        because: causeOf({ authorRuleIds: [id(23)] }),
      },
    ],
  },
  afterEdit: {
    title: 'A rule places the opening single combats before the battle, outside it',
    addRules: [rule(id(24), { kind: 'before', x: DUELS, y: BADR })],
    expected: {
      consistent: false,
      // Badr.start <= duels.start < duels.end < Badr.start: positivity of the combats is needed.
      contradiction: causeOf({
        authorRuleIds: [id(23), id(24)],
        builtIn: ['duration_positivity'],
      }),
    },
  },
  perspectives: [
    {
      perspectiveEntityId: prophet.entity.id,
      eventId: BADR,
      lead: [{ roleKey: 'commander', headline: PROPHET_HEADLINE }],
    },
    {
      perspectiveEntityId: ali.entity.id,
      eventId: BADR,
      lead: [{ roleKey: 'combatant', headline: ALI_HEADLINE }],
    },
  ],
};
