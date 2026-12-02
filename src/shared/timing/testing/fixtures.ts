import type { TimingRule } from '@/shared/model';

import type { CompileInput } from '../types';

import {
  before,
  containment,
  endpointDateAt,
  endpointOrder,
  equality,
  gap,
  instant,
  occurrenceDateAt,
  pendingDate,
  ref,
} from './rules';

/** Hand-proven engine inputs (plan 14.1). The reference and production solvers share them. */

export const momentary = (...ids: string[]) =>
  ids.map((id) => ({ id, kind: 'momentary' as const }));
export const durations = (...ids: string[]) => ids.map((id) => ({ id, kind: 'duration' as const }));
export const named = (rules: Record<string, TimingRule>) =>
  Object.entries(rules).map(([id, rule]) => ({ id, rule }));

export const closed = (lower: string, upper: string) => ({
  lower,
  lowerInclusive: true,
  upper,
  upperInclusive: true,
});
export const dayOne = { lower: '0', lowerInclusive: true, upper: '86400', upperInclusive: false };

const BRANCHING = { 'r-b1': before('root', 'b1'), 'r-b2': before('root', 'b2') };

const BADR = {
  events: durations('badr', 'life'),
  entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
  rules: named({ 'badr-end': endpointDateAt(ref('badr', 'end'), closed('0', '10')) }),
};
const participation = (impliedRulesEnabled: boolean) => ({
  participations: [
    { id: 'pt', entityId: 'p', eventId: 'badr', roleKey: 'exists', impliedRulesEnabled },
  ],
});

const cycle = (strict: boolean): Partial<CompileInput> => ({
  events: momentary('a', 'b', 'c'),
  rules: named({
    ab: endpointOrder(ref('a', 'end'), ref('b', 'start'), strict),
    bc: endpointOrder(ref('b', 'end'), ref('c', 'start'), strict),
    ca: endpointOrder(ref('c', 'end'), ref('a', 'start'), strict),
  }),
});

export const fixtures = {
  sameDayOrder: {
    events: momentary('a', 'b'),
    rules: named({
      'a-day': occurrenceDateAt('a', dayOne),
      'b-day': occurrenceDateAt('b', dayOne),
      order: before('a', 'b'),
    }),
  },
  strictContradiction: {
    events: momentary('a', 'b'),
    rules: named({
      'a-at': occurrenceDateAt('a', instant('0')),
      'b-at': occurrenceDateAt('b', instant('0')),
      order: before('a', 'b'),
    }),
  },
  floatingCycle: {
    events: momentary('a', 'b'),
    rules: named({ 'a-b': before('a', 'b'), 'b-a': before('b', 'a') }),
  },
  nonStrictEquality: {
    events: momentary('a', 'b'),
    rules: named({ same: equality(ref('a', 'start'), ref('b', 'start')) }),
  },
  gapContradiction: {
    events: momentary('a', 'b'),
    rules: named({
      'a-at': occurrenceDateAt('a', instant('0')),
      'b-at': occurrenceDateAt('b', instant('10')),
      far: gap('a', 'b', { unit: 'seconds', min: '20', max: null }),
    }),
  },
  openBounds: {
    events: momentary('x', 'known'),
    rules: named({
      'known-at': occurrenceDateAt('known', instant('100')),
      order: before('x', 'known'),
    }),
  },
  unanchoredBranching: { events: momentary('root', 'b1', 'b2'), rules: named(BRANCHING) },
  anchoredBranching: {
    events: momentary('root', 'b1', 'b2'),
    rules: named({ ...BRANCHING, 'b1-at': occurrenceDateAt('b1', instant('100')) }),
  },
  containment: {
    events: durations('inner', 'outer'),
    rules: named({
      within: containment('inner', 'outer'),
      'outer-start': endpointDateAt(ref('outer', 'start'), closed('0', '10')),
      'outer-end': endpointDateAt(ref('outer', 'end'), closed('90', '100')),
    }),
  },
  ongoingEntity: {
    events: durations('life'),
    entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
    rules: named({ born: endpointDateAt(ref('life', 'start'), closed('0', '10')) }),
  },
  impliedExistence: { ...BADR, ...participation(true) },
  impliedRulesOff: { ...BADR, ...participation(false) },
  pendingDate: {
    events: momentary('a', 'b'),
    rules: named({ pending: pendingDate(ref('a', 'start')), order: before('a', 'b') }),
  },
  pendingInOwnGroup: {
    events: momentary('a', 'z'),
    rules: named({ pending: pendingDate(ref('z', 'start')) }),
  },
  compileIssue: {
    events: momentary('a'),
    rules: named({ ghost: before('ghost', 'a'), 'a-at': occurrenceDateAt('a', instant('5')) }),
  },
  openUnitInterval: {
    events: momentary('x', 'y'),
    rules: named({
      'x-in': occurrenceDateAt('x', closed('0', '1')),
      'y-in': occurrenceDateAt('y', closed('0', '1')),
      order: before('x', 'y'),
    }),
  },
  nonStrictUndatedCycle: cycle(false),
  strictUndatedCycle: cycle(true),
  inconsistentBesideConsistent: {
    events: momentary('a', 'b', 'c'),
    rules: named({
      'a-b': before('a', 'b'),
      'b-a': before('b', 'a'),
      'c-at': occurrenceDateAt('c', instant('1')),
    }),
  },
  singleDated: {
    events: momentary('a'),
    rules: named({ 'a-at': occurrenceDateAt('a', instant('7')) }),
  },
  oneDatedOfTwo: {
    events: momentary('a', 'b'),
    rules: named({ 'a-at': occurrenceDateAt('a', instant('7')) }),
  },
  chainWithEnd: {
    events: momentary('a', 'b', 'c'),
    rules: named({
      'a-b': before('a', 'b'),
      'b-c': before('b', 'c'),
      'c-at': occurrenceDateAt('c', instant('9')),
    }),
  },
} satisfies Record<string, Partial<CompileInput>>;
