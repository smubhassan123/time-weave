import type { Endpoint, EventKind, RoleTimingProperty, TimingRule } from '@/shared/model';

import type { Weight } from './weight';

/** One end of one event. The fixed origin is a point too, but it is not listed here. */
export interface Point {
  readonly id: string;
  readonly eventId: string;
  readonly endpoint: Endpoint;
}

/** `to - from <= weight.value`, and `<` when `weight.strict` is 1 (plan 8.2). */
export interface Edge {
  readonly from: string;
  readonly to: string;
  readonly weight: Weight;
  /** The compiled rule this edge comes from: always a key of `CompiledRule.id`. */
  readonly ruleId: string;
}

export type ImpliedProperty = Exclude<RoleTimingProperty, 'none'>;

/**
 * Every rule that owns edges or was accepted from the author. Built-in rules are not rows: the
 * compiler names them from the ids of the things that cause them (ADR 0002).
 */
export type CompiledRule =
  | { readonly id: string; readonly kind: 'author'; readonly rule: TimingRule }
  | { readonly id: string; readonly kind: 'momentary'; readonly eventId: string }
  | { readonly id: string; readonly kind: 'positive'; readonly eventId: string }
  | {
      readonly id: string;
      readonly kind: 'implied';
      readonly participationId: string;
      readonly entityId: string;
      readonly eventId: string;
      readonly property: ImpliedProperty;
    }
  | {
      readonly id: string;
      readonly kind: 'envelope';
      /** The author age or year-count rule this envelope was derived from. */
      readonly authorRuleId: string;
    };

/** A rule, participation, or entity the compiler could not use, and why. It adds no edges. */
export type CompileIssue =
  | { readonly code: 'unknown_event'; readonly sourceId: string; readonly eventId: string }
  | {
      readonly code: 'missing_endpoint';
      readonly sourceId: string;
      readonly eventId: string;
      readonly endpoint: Endpoint;
    }
  | {
      readonly code: 'occurrence_window_on_duration';
      readonly sourceId: string;
      readonly eventId: string;
    }
  | { readonly code: 'unknown_role'; readonly sourceId: string; readonly roleKey: string }
  | { readonly code: 'unknown_entity'; readonly sourceId: string; readonly entityId: string }
  | {
      readonly code: 'envelope_out_of_range';
      readonly sourceId: string;
      readonly message: string;
    };

export interface CompileEvent {
  readonly id: string;
  readonly kind: EventKind;
}

export interface CompileEntity {
  readonly id: string;
  readonly lifespanEventId: string;
  readonly isOngoing: boolean;
}

export interface CompileParticipation {
  readonly id: string;
  readonly entityId: string;
  readonly eventId: string;
  readonly roleKey: string;
  readonly impliedRulesEnabled: boolean;
}

export interface CompileRule {
  /** The id of the rule version. */
  readonly id: string;
  readonly rule: TimingRule;
}

/** What the compiler reads. The caller has already parsed every record with the model schemas. */
export interface CompileInput {
  readonly events: readonly CompileEvent[];
  readonly entities: readonly CompileEntity[];
  /** Role key to timing property, from the roles table. */
  readonly roles: ReadonlyMap<string, RoleTimingProperty>;
  readonly participations: readonly CompileParticipation[];
  readonly rules: readonly CompileRule[];
}

/** A connected set of events (plan 8.3) and every edge that touches them. */
export interface Group {
  /** The smallest event id in the group. */
  readonly id: string;
  readonly eventIds: readonly string[];
  /** Includes the edges to the origin of the group's points. */
  readonly edges: readonly Edge[];
}

export interface CompileOutput {
  readonly points: readonly Point[];
  readonly edges: readonly Edge[];
  readonly rules: readonly CompiledRule[];
  readonly groups: readonly Group[];
  /** Date rules that add no bound: normalization pending, or approximate with no tolerance. */
  readonly pendingRuleIds: readonly string[];
  readonly issues: readonly CompileIssue[];
}
