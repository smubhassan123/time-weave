import {
  account,
  causeOf,
  durationEvent,
  end,
  momentaryEvent,
  participation,
  range,
  rule,
  start,
  windowOf,
} from './build';
import { abuBakr, ali, castOf, prophet } from './cast';
import { datedRule, HIJRI_RABI_I_1 } from './dates';
import { fixtureIds } from './ids';
import type { Fixture } from './types';

const id = fixtureIds(30);
const HIJRA = id(10);
const ALI_EMIGRATION = id(11);

// Hand-derived from Rabīʿ I 1 AH = [-42516662400, -42513724800) (see `dates.ts`).
const ARRIVAL_LOWER = '-42516662400';
const ARRIVAL_UPPER = '-42513724800';
/** The earliest start is 30 days before the earliest arrival, and attained. */
const START_LOWER = '-42519254400';
/** The latest start is 1 day before the latest arrival, and not attained. */
const START_UPPER = '-42513811200';

const { entities, lifespans } = castOf(prophet, abuBakr, ali);

/**
 * Plan 3.1. One shared event with three participations that differ only in role, and ʿAlī's
 * emigration as its own event after the Hijra starts. Arrival in Rabīʿ I 1 AH, and a journey of
 * between 1 and 30 days. Dates are illustrative.
 */
export const hijra: Fixture = {
  id: 'worked-hijra',
  title: 'The Hijra: one event, three roles, and a part that became its own event',
  plan: '3.1, 2.9',
  input: {
    entities,
    events: [
      ...lifespans,
      durationEvent(HIJRA, 'The Hijra'),
      momentaryEvent(ALI_EMIGRATION, 'ʿAlī’s emigration'),
    ],
    participations: [
      participation(prophet.entity.id, HIJRA, 'emigrant', {
        roleLabel: 'Emigrant (leader)',
        headline: 'Led the emigration from Mecca to Medina',
        narrative: account('Left Mecca by night with Abu Bakr and reached Medina.'),
      }),
      participation(abuBakr.entity.id, HIJRA, 'companion', {
        roleLabel: 'Companion on the journey',
        headline: 'Travelled with the Prophet and shared the cave',
      }),
      participation(ali.entity.id, HIJRA, 'stayed-behind', {
        roleLabel: 'Stayed behind in Mecca',
        headline: 'Slept in the Prophet’s bed and returned the entrusted goods',
        narrative: account('Stayed in Mecca to return what had been entrusted to the Prophet.'),
      }),
      participation(ali.entity.id, ALI_EMIGRATION, 'emigrant'),
    ],
    rules: [
      datedRule(id(21), end(HIJRA), HIJRI_RABI_I_1),
      rule(id(22), { kind: 'duration', x: HIJRA, elapsed: { unit: 'days', min: '1', max: '30' } }),
      rule(id(23), { kind: 'starts_before', x: HIJRA, y: ALI_EMIGRATION }),
    ],
  },
  expected: {
    consistent: true,
    windows: [
      windowOf(end(HIJRA), range(ARRIVAL_LOWER, ARRIVAL_UPPER)),
      windowOf(start(HIJRA), range(START_LOWER, START_UPPER)),
      // After the Hijra starts, so the earliest start is excluded; nothing bounds it above.
      windowOf(start(ALI_EMIGRATION), range(START_LOWER, null, '()')),
      // Each of the three took part, so was born before the arrival and died after the start.
      windowOf(start(prophet.lifespan.id), range(null, ARRIVAL_UPPER, '()')),
      windowOf(end(prophet.lifespan.id), range(START_LOWER, null)),
      windowOf(start(abuBakr.lifespan.id), range(null, ARRIVAL_UPPER, '()')),
      windowOf(end(abuBakr.lifespan.id), range(START_LOWER, null)),
      windowOf(start(ali.lifespan.id), range(null, ARRIVAL_UPPER, '()')),
      // ʿAlī also took part in the emigration, which is strictly after the Hijra starts.
      windowOf(end(ali.lifespan.id), range(START_LOWER, null, '()')),
    ],
    order: [{ a: start(HIJRA), b: start(ALI_EMIGRATION), answer: 'before' }],
    entailments: [
      {
        a: start(ALI_EMIGRATION),
        b: end(ali.lifespan.id),
        strict: false,
        entailed: true,
        because: causeOf({
          participations: [
            { entityId: ali.entity.id, eventId: ALI_EMIGRATION, roleKey: 'emigrant' },
          ],
          builtIn: ['implied_participation'],
        }),
      },
    ],
  },
  perspectives: [
    {
      perspectiveEntityId: prophet.entity.id,
      eventId: HIJRA,
      lead: [{ roleKey: 'emigrant', headline: 'Led the emigration from Mecca to Medina' }],
    },
    {
      perspectiveEntityId: abuBakr.entity.id,
      eventId: HIJRA,
      lead: [{ roleKey: 'companion', headline: 'Travelled with the Prophet and shared the cave' }],
    },
    {
      perspectiveEntityId: ali.entity.id,
      eventId: HIJRA,
      lead: [
        {
          roleKey: 'stayed-behind',
          headline: 'Slept in the Prophet’s bed and returned the entrusted goods',
        },
      ],
    },
  ],
};
