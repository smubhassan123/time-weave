import type { DateInput } from '@/shared/calendar';
import type {
  BoundKind,
  DateOriginal,
  DateRuleFields,
  Endpoint,
  EntityType,
  EntityVersion,
  EventVersion,
  Numrange,
  NumrangeBounds,
  ParticipationVersion,
  TimingRule,
} from '@/shared/model';

/**
 * The shapes of the acceptance fixtures (plan 3 and 14.1). A fixture is a scenario (what the
 * author saved, as M8 records) and what the engine must answer for it.
 *
 * The expected-result types are PROVISIONAL. The engine's own output types belong to M16 and M18
 * (FU-5: the status, basis, and order vocabulary is not settled), so these are small plain
 * shapes in the words of plan 8.5 and 9.3. M16 to M19 may reshape them, and then reshape the
 * data with them. Every expected value is exact, never a midpoint.
 */

/** One of the two points of an event (plan 5.7). A momentary event's two points are equal. */
export interface PointRef {
  eventId: string;
  endpoint: Endpoint;
}

// Scenario -------------------------------------------------------------------------------------

/** An entity with the duration event that is its lifespan (plan 2.2). */
export interface FixtureEntity {
  id: string;
  type: EntityType;
  lifespanEventId: string;
  version: EntityVersion;
}

export interface FixtureEvent {
  id: string;
  version: EventVersion;
}

/** A stored timing rule with its stable id. A new version of a rule keeps the id. */
export interface FixtureRule {
  id: string;
  rule: TimingRule;
}

/** What the author saved. Lifespan events are in `events`, with display class `lifespan`. */
export interface ScenarioInput {
  entities: FixtureEntity[];
  events: FixtureEvent[];
  participations: ParticipationVersion[];
  rules: FixtureRule[];
}

// Expected results -----------------------------------------------------------------------------

/** The feasible window of a point (plan 5.11). `kind` is derived from it by the model's rule. */
export interface ExpectedWindow {
  point: PointRef;
  window: NumrangeBounds;
  kind: BoundKind;
}

/** How two points compare (plan 8.5). `before` and `after` are strict. */
export type OrderAnswer = 'before' | 'after' | 'same_time' | 'unknown';

export interface ExpectedOrder {
  a: PointRef;
  b: PointRef;
  answer: OrderAnswer;
}

/**
 * The built-in rules of plan 8.2, named as the compiler names them: a compiled rule id is
 * `builtin:<name>:<id of what causes it>` (`momentary` and `positive` by event, `implied` by
 * participation, `envelope` by author rule).
 */
export type BuiltInRuleName = 'momentary' | 'positive' | 'implied' | 'envelope';

export interface ParticipationRef {
  entityId: string;
  eventId: string;
  roleKey: string;
}

/**
 * What an explanation or a conflict must name. For a conflict, every listed author rule and
 * participation must be in the reported set, and the set must be inconsistent alone (plan 8.6:
 * a conflict is an actual chain, not necessarily the smallest). `builtIn` lists only built-in
 * rules whose use is certain however the compiler encodes the author's rules.
 */
export interface Cause {
  authorRuleIds: string[];
  participations: ParticipationRef[];
  builtIn: BuiltInRuleName[];
}

/**
 * Whether `a <= b` (or `a < b` when `strict`) holds in every solution. Non-strict entailment is
 * how plan 9.3 reads status (`birth <= E.start`), and it is not an order answer of its own.
 */
export interface ExpectedEntailment {
  a: PointRef;
  b: PointRef;
  strict: boolean;
  entailed: boolean;
  because?: Cause;
}

/** The tightest bounds on `to - from`, in seconds (plan 8.5). */
export interface ExpectedDifference {
  from: PointRef;
  to: PointRef;
  window: NumrangeBounds;
}

export type CrossSectionStatus =
  'alive' | 'not_yet_born' | 'deceased' | 'begins_during' | 'ends_during' | 'possibly';

/** One life at an event cursor (plan 9.3). `age` is `E.start - birth` in seconds, null if unbounded. */
export interface ExpectedCrossSectionEntry {
  entityId: string;
  status: CrossSectionStatus;
  age: NumrangeBounds | null;
  roles: string[];
  /** `age` read back in whole solar years, rounded outward (calendar `elapsedToYears`). */
  ageSolarYears?: { min: number; max: number };
  /** The age by subtracting calendar windows, which the engine's answer must be tighter than. */
  naiveAge?: NumrangeBounds;
  /** The status a reading of the date windows alone would give, which differs from `status`. */
  naiveStatus?: CrossSectionStatus;
}

export interface ExpectedCrossSection {
  cursorEventId: string;
  entries: ExpectedCrossSectionEntry[];
}

export type MembershipAnswer = 'definitely' | 'possibly' | 'not';

/** Whether an event falls inside a period (plan 9.4). */
export interface ExpectedMembership {
  eventId: string;
  periodEventId: string;
  answer: MembershipAnswer;
}

/** A momentary event's value in a complete assignment, as a canonical decimal string. */
export interface AssignmentValue {
  eventId: string;
  value: string;
}

/** One possible arrangement (plan 8.7): a witness that satisfies every rule, and one that does not. */
export interface ExpectedArrangement {
  witness: AssignmentValue[];
  rejected: AssignmentValue[];
}

/** Occupancy of a duration (plan 10.4 and 9.4). */
export interface ExpectedOccupancy {
  eventId: string;
  possibleExtent: NumrangeBounds;
  definiteCore: Numrange;
  queries: {
    window: NumrangeBounds;
    possiblyActive: boolean;
    definitelyOverlaps: boolean;
  }[];
}

/** What the engine must answer for a scenario. A field that is absent is not asserted. */
export type Expected =
  | { consistent: false; contradiction: Cause }
  | {
      consistent: true;
      /** A complete partition of the scenario's events into groups (plan 8.3). */
      groups?: string[][];
      windows?: ExpectedWindow[];
      /** Points that do not exist, such as the end of an ongoing lifespan. */
      absentPoints?: PointRef[];
      order?: ExpectedOrder[];
      entailments?: ExpectedEntailment[];
      differences?: ExpectedDifference[];
      crossSection?: ExpectedCrossSection;
      periodMembership?: ExpectedMembership[];
      arrangement?: ExpectedArrangement;
      occupancy?: ExpectedOccupancy[];
    };

/** An edit applied to the scenario, and the answer after it. Replacing a rule keeps its id. */
export interface AfterEdit {
  title: string;
  replaceRules?: FixtureRule[];
  removeRuleIds?: string[];
  addRules?: FixtureRule[];
  expected: Expected;
}

/** What a reader sees when an event is opened as one of its participants (plan 2.9). Not engine output. */
export interface ExpectedPerspective {
  perspectiveEntityId: string;
  eventId: string;
  /** The participations that lead, in order, with their headlines. */
  lead: { roleKey: string; headline: string | null }[];
}

export interface Fixture {
  /** A readable key, unique across all fixtures. */
  id: string;
  title: string;
  /** The plan sections it comes from. */
  plan: string;
  input: ScenarioInput;
  expected: Expected;
  afterEdit?: AfterEdit;
  perspectives?: ExpectedPerspective[];
}

// Dates and unsupported input ------------------------------------------------------------------

/** A date the author can enter, with the window it must normalize to (plan 5.4). */
export interface DateCase {
  id: string;
  title: string;
  plan: string;
  /** The author's wording, kept with the rule. */
  originalText: string;
  original: DateOriginal;
  /**
   * Set when the wording is approximate and the author gave a tolerance in whole years, which is
   * the only way it constrains anything (plan 5.12). The stored rule keeps the window, not this.
   */
  toleranceYears?: number;
  window: NumrangeBounds;
  /** The date as the source states it, and (for Hijri) with the CE span of the widened window. */
  label?: { source: string; dual?: string };
}

/** What happens to input the app cannot interpret as a bound (plan 5.6, 5.8, 16). */
export type UnsupportedBehavior =
  | {
      /** Saved as source text; the date says "interpretation pending". */
      kind: 'pending';
      /** The stored rule fields: original text kept, no bound. */
      stored: DateRuleFields;
    }
  | {
      /** Saved as an approximate label with no bound. */
      kind: 'approximate';
      stored: DateRuleFields;
    }
  | {
      /** No rule is saved: the date is unknown. */
      kind: 'unknown';
    }
  | {
      /** An impossible date: never saved as a rule. */
      kind: 'invalid';
    }
  | {
      /** An author-facing rule the app does not offer, rejected with this reason. */
      kind: 'rejected';
      reason: string;
    };

export interface UnsupportedInput {
  id: string;
  title: string;
  plan: string;
  /** What the author enters: a date for the calendar module, or a product rule for the model. */
  input: { form: 'date'; value: DateInput } | { form: 'product_rule'; value: unknown };
  expected: UnsupportedBehavior;
}

// The matrix -----------------------------------------------------------------------------------

/**
 * One row of plan 14.1. A row is engine-level when its expected behaviour is an output of date
 * normalization or the timing engine: bounds, bound kinds, order answers, contradictions,
 * groups, derived status, age, or period membership, an example arrangement or witness, and
 * query occupancy. Rows about publishing, releases, links, rich text, imagery, import, payload
 * shape and pagination, and perspective presentation are not, and name the milestone that owns
 * their test.
 */
export type MatrixRow =
  | { area: string; case: string; level: 'engine'; fixtures: string[] }
  | { area: string; case: string; level: 'other'; ownerMilestone: string };
