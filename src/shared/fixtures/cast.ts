import { entityWithLifespan } from './build';
import { fixtureIds } from './ids';
import type { FixtureEntity, FixtureEvent } from './types';

const id = fixtureIds(0);

/**
 * The people of the worked examples. A person has the same id in every fixture that uses them,
 * and the same record. Names are the common forms; the honorific is a key, never part of a name
 * (plan 11.3). Dates and roles are illustrative (plan 3).
 */
export const prophet = entityWithLifespan(id(1), id(2), 'Muḥammad', {
  names: { ism: 'Muḥammad', arabic: 'محمد' },
  honorificKey: 'the-prophet',
});
export const abuBakr = entityWithLifespan(id(3), id(4), 'Abu Bakr', {
  names: { kunya: 'Abū Bakr', laqab: 'al-Ṣiddīq', arabic: 'أبو بكر' },
  honorificKey: 'companion',
});
export const ali = entityWithLifespan(id(5), id(6), 'ʿAlī', {
  names: { ism: 'ʿAlī', arabic: 'علي' },
  honorificKey: 'companion',
});
export const hamzah = entityWithLifespan(id(7), id(8), 'Ḥamzah', {
  names: { ism: 'Ḥamzah', arabic: 'حمزة' },
  honorificKey: 'companion',
});

type Person = ReturnType<typeof entityWithLifespan>;

/** The entity records and lifespan events of some people, for a scenario's input. */
export function castOf(...people: Person[]): {
  entities: FixtureEntity[];
  lifespans: FixtureEvent[];
} {
  return {
    entities: people.map((person) => person.entity),
    lifespans: people.map((person) => person.lifespan),
  };
}
