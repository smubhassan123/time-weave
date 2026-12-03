import { CalendarError, yearCountEnvelope } from '@/shared/calendar';
import { assertNever, compareText } from '@/shared/helpers';
import type { Endpoint, EventKind, TimingRule } from '@/shared/model';

import { diffBound, elapsedWindow, lessEq, same, windowOf } from './arcs';
import type { Arc } from './arcs';
import { builtinRuleId } from './builtin-rule';
import { groupEvents } from './groups';
import { ORIGIN, pointId } from './points';
import type {
  CompileEntity,
  CompileInput,
  CompileIssue,
  CompileOutput,
  CompiledRule,
  Edge,
  ImpliedProperty,
  Point,
} from './types';

/** Stored with a solved result (ADR 0002). Bump it when this file's output changes. */
export const COMPILER_VERSION = '1';

interface Builder {
  readonly kinds: Map<string, EventKind>;
  readonly points: Map<string, Point>;
  readonly edges: Edge[];
  readonly rules: CompiledRule[];
  readonly pendingRuleIds: string[];
  readonly issues: CompileIssue[];
}

function byId<T extends { readonly id: string }>(a: T, b: T): number {
  return compareText(a.id, b.id);
}

function addRule(b: Builder, rule: CompiledRule, arcs: readonly Arc[]): void {
  b.rules.push(rule);
  for (const arc of arcs) {
    b.edges.push({ ...arc, ruleId: rule.id });
  }
}

/**
 * Looks up the points one rule needs. A point that is missing is recorded as an issue, and the
 * rule is dropped by the caller (`ok()` is false), so it adds no edges.
 */
function resolver(b: Builder, sourceId: string) {
  let ok = true;
  const reported = new Set<string>();
  return {
    at(eventId: string, endpoint: Endpoint): string {
      const id = pointId(eventId, endpoint);
      if (!b.points.has(id)) {
        ok = false;
        // One issue per unknown event, or per missing endpoint of a known event.
        const known = b.kinds.has(eventId);
        const key = known ? id : eventId;
        if (!reported.has(key)) {
          reported.add(key);
          b.issues.push(
            known
              ? { code: 'missing_endpoint', sourceId, eventId, endpoint }
              : { code: 'unknown_event', sourceId, eventId },
          );
        }
      }
      return id;
    },
    ok: () => ok,
  };
}

function addPointsAndBuiltins(b: Builder, input: CompileInput, ongoing: ReadonlySet<string>): void {
  for (const event of [...input.events].sort(byId)) {
    b.kinds.set(event.id, event.kind);
    // An ongoing entity's lifespan has no end point (plan 2.1).
    const endpoints: Endpoint[] = ongoing.has(event.id) ? ['start'] : ['start', 'end'];
    for (const endpoint of endpoints) {
      const id = pointId(event.id, endpoint);
      b.points.set(id, { id, eventId: event.id, endpoint });
    }
    const [start, end] = [pointId(event.id, 'start'), pointId(event.id, 'end')];
    if (!b.points.has(end)) {
      continue;
    }
    if (event.kind === 'momentary') {
      addRule(
        b,
        { id: builtinRuleId('momentary', event.id), kind: 'momentary', eventId: event.id },
        [...same(start, end)],
      );
    } else {
      addRule(b, { id: builtinRuleId('positive', event.id), kind: 'positive', eventId: event.id }, [
        ...lessEq(start, end, true),
      ]);
    }
  }
}

function compileAuthorRule(b: Builder, id: string, rule: TimingRule): void {
  const author: CompiledRule = { id, kind: 'author', rule };
  const r = resolver(b, id);
  switch (rule.kind) {
    case 'occurrence_window': {
      const { eventId } = rule.eventA;
      if (b.kinds.get(eventId) === 'duration') {
        b.issues.push({ code: 'occurrence_window_on_duration', sourceId: id, eventId });
        return;
      }
      const points = [r.at(eventId, 'start'), r.at(eventId, 'end')];
      if (r.ok()) {
        addDateRule(b, author, rule, points);
      }
      return;
    }
    case 'endpoint_window': {
      const point = r.at(rule.eventA.eventId, rule.eventA.endpoint);
      if (r.ok()) {
        addDateRule(b, author, rule, [point]);
      }
      return;
    }
    case 'endpoint_order': {
      const a = r.at(rule.eventA.eventId, rule.eventA.endpoint);
      const c = r.at(rule.eventB.eventId, rule.eventB.endpoint);
      if (r.ok()) {
        addRule(b, author, lessEq(a, c, rule.definition.strict));
      }
      return;
    }
    case 'equality': {
      const a = r.at(rule.eventA.eventId, rule.eventA.endpoint);
      const c = r.at(rule.eventB.eventId, rule.eventB.endpoint);
      if (r.ok()) {
        addRule(b, author, same(a, c));
      }
      return;
    }
    case 'containment': {
      // eventA is inside eventB: B.start <= A.start and A.end <= B.end.
      const inner = [r.at(rule.eventA.eventId, 'start'), r.at(rule.eventA.eventId, 'end')] as const;
      const outer = [r.at(rule.eventB.eventId, 'start'), r.at(rule.eventB.eventId, 'end')] as const;
      if (r.ok()) {
        addRule(b, author, [
          ...lessEq(outer[0], inner[0], false),
          ...lessEq(inner[1], outer[1], false),
        ]);
      }
      return;
    }
    case 'elapsed_gap': {
      const a = r.at(rule.eventA.eventId, rule.eventA.endpoint);
      const c = r.at(rule.eventB.eventId, rule.eventB.endpoint);
      if (r.ok()) {
        addRule(b, author, diffBound(a, c, elapsedWindow(rule.definition)));
      }
      return;
    }
    case 'duration': {
      const start = r.at(rule.eventA.eventId, 'start');
      const end = r.at(rule.eventA.eventId, 'end');
      if (r.ok()) {
        addRule(b, author, diffBound(start, end, elapsedWindow(rule.definition)));
      }
      return;
    }
    case 'age':
    case 'elapsed_calendar_years': {
      const a = r.at(rule.eventA.eventId, rule.eventA.endpoint);
      const c = r.at(rule.eventB.eventId, rule.eventB.endpoint);
      if (r.ok()) {
        addEnvelope(b, author, rule, a, c);
      }
      return;
    }
    default:
      assertNever(rule);
  }
}

/**
 * A date rule bounds each point against the origin. Without a normalized bound (pending, or
 * approximate wording with no tolerance) it adds nothing: a missing date stays missing.
 */
function addDateRule(
  b: Builder,
  author: CompiledRule,
  rule: Extract<TimingRule, { kind: 'occurrence_window' | 'endpoint_window' }>,
  points: readonly string[],
): void {
  const bound = rule.normalizationState === 'normalized' ? rule.definition.bound : null;
  if (bound === null) {
    b.pendingRuleIds.push(author.id);
    addRule(b, author, []);
    return;
  }
  const window = windowOf(bound);
  addRule(
    b,
    author,
    points.flatMap((point) => diffBound(ORIGIN, point, window)),
  );
}

/** The author rule is kept, and a built-in envelope rule owns the edges (plan 8.2). */
function addEnvelope(
  b: Builder,
  author: CompiledRule,
  rule: Extract<TimingRule, { kind: 'age' | 'elapsed_calendar_years' }>,
  from: string,
  to: string,
): void {
  const form = rule.kind === 'age' ? 'age' : rule.yearCountForm;
  try {
    const window = windowOf(yearCountEnvelope(rule.sourceCalendar, form, rule.definition.years));
    addRule(b, author, []);
    addRule(
      b,
      { id: builtinRuleId('envelope', author.id), kind: 'envelope', authorRuleId: author.id },
      diffBound(from, to, window),
    );
  } catch (error) {
    if (!(error instanceof CalendarError)) {
      throw error;
    }
    b.issues.push({ code: 'envelope_out_of_range', sourceId: author.id, message: error.message });
  }
}

/** The edges of a role property (plan 2.4), for lifespan `L` and event `E`. All are non-strict. */
function impliedArcs(
  b: Builder,
  r: ReturnType<typeof resolver>,
  property: ImpliedProperty,
  lifespanId: string,
  eventId: string,
): Arc[] {
  switch (property) {
    case 'exists_during': {
      const arcs = lessEq(r.at(lifespanId, 'start'), r.at(eventId, 'end'), false);
      // An ongoing entity has no end, so only the first half applies. That is not an error.
      if (b.points.has(pointId(lifespanId, 'end'))) {
        arcs.push(...lessEq(r.at(eventId, 'start'), r.at(lifespanId, 'end'), false));
      }
      return arcs;
    }
    case 'ends_in_event':
      return [
        ...lessEq(r.at(eventId, 'start'), r.at(lifespanId, 'end'), false),
        ...lessEq(r.at(lifespanId, 'end'), r.at(eventId, 'end'), false),
      ];
    case 'begins_in_event':
      return [
        ...lessEq(r.at(eventId, 'start'), r.at(lifespanId, 'start'), false),
        ...lessEq(r.at(lifespanId, 'start'), r.at(eventId, 'end'), false),
      ];
    case 'after_end':
      return lessEq(r.at(lifespanId, 'end'), r.at(eventId, 'start'), false);
    default:
      return assertNever(property);
  }
}

function compileImplied(b: Builder, input: CompileInput, entities: Map<string, CompileEntity>) {
  for (const participation of [...input.participations].sort(byId)) {
    if (!participation.impliedRulesEnabled) {
      continue;
    }
    const { id, entityId, eventId, roleKey } = participation;
    const property = input.roles.get(roleKey);
    if (property === undefined) {
      b.issues.push({ code: 'unknown_role', sourceId: id, roleKey });
      continue;
    }
    const entity = entities.get(entityId);
    if (entity === undefined) {
      b.issues.push({ code: 'unknown_entity', sourceId: id, entityId });
      continue;
    }
    if (property === 'none') {
      continue;
    }
    const r = resolver(b, id);
    const arcs = impliedArcs(b, r, property, entity.lifespanEventId, eventId);
    if (r.ok()) {
      addRule(
        b,
        {
          id: builtinRuleId('implied', id),
          kind: 'implied',
          participationId: id,
          entityId,
          eventId,
          property,
        },
        arcs,
      );
    }
  }
}

/**
 * Compiles events, lifespans, author rules, and role-implied rules into edges (plan 8.2) and
 * groups the connected events (plan 8.3). A rule it cannot use is reported in `issues` and adds
 * no edges. The output does not depend on the order of the input, and ids are assumed unique.
 */
export function compileRules(input: CompileInput): CompileOutput {
  const b: Builder = {
    kinds: new Map(),
    points: new Map(),
    edges: [],
    rules: [],
    pendingRuleIds: [],
    issues: [],
  };
  const entities = new Map(input.entities.map((entity) => [entity.id, entity]));
  const eventIds = new Set(input.events.map((event) => event.id));
  const ongoing = new Set<string>();
  for (const entity of [...input.entities].sort(byId)) {
    if (!eventIds.has(entity.lifespanEventId)) {
      b.issues.push({
        code: 'unknown_event',
        sourceId: entity.id,
        eventId: entity.lifespanEventId,
      });
    } else if (entity.isOngoing) {
      ongoing.add(entity.lifespanEventId);
    }
  }

  addPointsAndBuiltins(b, input, ongoing);
  for (const { id, rule } of [...input.rules].sort(byId)) {
    compileAuthorRule(b, id, rule);
  }
  compileImplied(b, input, entities);

  const points = [...b.points.values()];
  return {
    points,
    edges: b.edges,
    rules: b.rules,
    groups: groupEvents(points, b.edges),
    pendingRuleIds: b.pendingRuleIds,
    issues: b.issues,
  };
}
