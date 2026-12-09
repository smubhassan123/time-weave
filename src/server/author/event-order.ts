import 'server-only';

import { orderAnswerText } from '@/server/public/order-words';
import { compileInput, planRelease } from '@/server/release';
import type { Manifest, ReleasePlan, ReleaseRepos } from '@/server/release';
import { createRepositories } from '@/server/repo';
import type { SessionClient } from '@/server/supabase/session-client';
import { assertNever, compareText } from '@/shared/helpers';
import { eventOrderResponseSchema } from '@/shared/model';
import type {
  EventOrderQuery,
  EventOrderResponse,
  OrderAnswer,
  OrderRule,
  RelatedEventOrder,
  TimingRule,
  WorkspaceTarget,
} from '@/shared/model';
import { compareRational, createExplanations, createQueries, pointId } from '@/shared/timing';
import type {
  CompileOutput,
  CompiledRule,
  EndpointWindow,
  Explanations,
  Rational,
  SolveResult,
} from '@/shared/timing';

import { solvedWindows } from './bounds';

type Windows = ReadonlyMap<string, EndpointWindow>;

/** Earlier first: the lower bound of the start (none is before all), then the upper (none is after all), then the id. */
function compareStarts(windows: Windows, a: string, b: string): number {
  const first = windows.get(pointId(a, 'start'));
  const second = windows.get(pointId(b, 'start'));
  if (first !== undefined && second !== undefined) {
    const lower = compareBounds(first.lower, second.lower, -1);
    return lower || compareBounds(first.upper, second.upper, 1) || compareText(a, b);
  }
  return compareText(a, b);
}

/** Compares two bounds of a window, where an unbounded side (`null`) sorts to `unbounded` (-1: first, 1: last). */
function compareBounds(a: Rational | null, b: Rational | null, unbounded: -1 | 1): number {
  if (a === null || b === null) {
    return a === b ? 0 : a === null ? unbounded : -unbounded;
  }
  return compareRational(a, b);
}

/** The events a rule of any kind joins to the start or end of this one, so that something decides their order. */
function linkedEvents(compiled: CompileOutput, eventId: string): Set<string> {
  const own = new Set([pointId(eventId, 'start'), pointId(eventId, 'end')]);
  const eventOf = new Map(compiled.points.map((point) => [point.id, point.eventId]));
  const linked = new Set<string>();
  for (const { from, to } of compiled.edges) {
    const other = own.has(from) ? eventOf.get(to) : own.has(to) ? eventOf.get(from) : undefined;
    if (other !== undefined) {
      linked.add(other);
    }
  }
  return linked;
}

/**
 * For each entity that takes part in the event, the event just before and just after it among
 * that entity's events, by when they begin (the reader's neighbours in a life, found from the
 * solved windows, never from a midpoint).
 */
function neighboursInLives(manifest: Manifest, windows: Windows, eventId: string): Set<string> {
  const inPlan = new Set(manifest.events.map(({ row }) => row.id));
  const neighbours = new Set<string>();
  const entityIds = manifest.participations
    .filter(({ row }) => row.event_id === eventId)
    .map(({ row }) => row.entity_id);
  for (const entityId of new Set(entityIds)) {
    const life = [
      ...new Set(
        manifest.participations
          .filter(({ row }) => row.entity_id === entityId && inPlan.has(row.event_id))
          .map(({ row }) => row.event_id),
      ),
    ].sort((a, b) => compareStarts(windows, a, b));
    const index = life.indexOf(eventId);
    for (const other of [life[index - 1], life[index + 1]]) {
      if (other !== undefined) {
        neighbours.add(other);
      }
    }
  }
  return neighbours;
}

/** What the editor of an event is: the entity's for a lifespan event, the event's own for any other. */
function editorOf(manifest: Manifest, eventId: string): WorkspaceTarget {
  const owner = manifest.events.find(({ row }) => row.id === eventId)?.row.owner_entity_id;
  return owner === undefined || owner === null
    ? { type: 'event', id: eventId }
    : { type: 'entity', id: owner };
}

/** The title of an event, whatever its state. */
const titleOf = (manifest: Manifest, id: string): string =>
  manifest.references.name('event', id) ?? manifest.references.label('event', id);

const namesEvent = (rule: TimingRule, eventId: string): boolean =>
  rule.eventA.eventId === eventId || ('eventB' in rule && rule.eventB.eventId === eventId);

/** The rules of a chain as the editor words them, one for each (an envelope is its author rule). */
function rulesOf(
  manifest: Manifest,
  compiled: CompileOutput,
  eventId: string,
  ruleIds: readonly string[],
): OrderRule[] {
  const byId = new Map<string, CompiledRule>(compiled.rules.map((rule) => [rule.id, rule]));

  function describe(rule: CompiledRule): OrderRule | null {
    switch (rule.kind) {
      case 'author': {
        // The open event's editor shows every rule that names it, and the first event's the rest.
        const subjectEventId = namesEvent(rule.rule, eventId) ? eventId : rule.rule.eventA.eventId;
        return {
          kind: 'author',
          ruleId: rule.id,
          rule: rule.rule,
          subjectEventId,
          editor: editorOf(manifest, subjectEventId),
        };
      }
      case 'implied':
        return {
          kind: 'implied',
          participationId: rule.participationId,
          entityName: manifest.references.name('entity', rule.entityId) ?? rule.entityId,
          eventTitle: titleOf(manifest, rule.eventId),
          property: rule.property,
          editor: editorOf(manifest, rule.eventId),
        };
      case 'momentary':
      case 'positive':
        return { kind: rule.kind, eventTitle: titleOf(manifest, rule.eventId) };
      case 'envelope':
        return null;
      default:
        return assertNever(rule);
    }
  }

  // An envelope is the elapsed-year rule it was made from: the author's own rule.
  const resolved = ruleIds.map((ruleId) => {
    const rule = byId.get(ruleId);
    return rule?.kind === 'envelope' ? rule.authorRuleId : ruleId;
  });
  return [...new Set(resolved)].flatMap((ruleId) => {
    const rule = byId.get(ruleId);
    const described = rule === undefined ? null : describe(rule);
    return described === null ? [] : [described];
  });
}

/** The ids of the rules the derivations use, each once, in the order of their steps. */
const chainRuleIds = (
  derivations: readonly ({ readonly steps: readonly { readonly ruleId: string }[] } | null)[],
): string[] => [
  ...new Set(
    derivations.flatMap((derivation) => derivation?.steps.map((step) => step.ruleId) ?? []),
  ),
];

/** The chain that decides `answer` for the starts of `a` and `b`; none for an order no rule decides. */
function decidingRuleIds(explanations: Explanations, answer: OrderAnswer, a: string, b: string) {
  switch (answer) {
    case 'before':
      return chainRuleIds([explanations.entailment(a, b, true)]);
    case 'after':
      return chainRuleIds([explanations.entailment(b, a, true)]);
    case 'same_time':
      return chainRuleIds([
        explanations.entailment(a, b, false),
        explanations.entailment(b, a, false),
      ]);
    case 'unknown':
      return [];
    default:
      return assertNever(answer);
  }
}

function relatedOrder(
  manifest: Manifest,
  compiled: CompileOutput,
  solved: SolveResult,
  eventId: string,
): RelatedEventOrder[] {
  const windows = solvedWindows(solved);
  const queries = createQueries(compileInput(manifest), compiled, solved);
  const explanations = createExplanations(compiled, solved);
  const related = new Set([
    ...linkedEvents(compiled, eventId),
    ...neighboursInLives(manifest, windows, eventId),
  ]);
  related.delete(eventId);

  return [...related]
    .sort((a, b) => compareStarts(windows, a, b))
    .map((otherId) => {
      const [start, otherStart] = [pointId(eventId, 'start'), pointId(otherId, 'start')];
      const answer = queries.order(start, otherStart);
      return {
        eventId: otherId,
        title: titleOf(manifest, otherId),
        editor: editorOf(manifest, otherId),
        answer,
        detail: orderAnswerText(answer, {
          event: titleOf(manifest, eventId),
          other: titleOf(manifest, otherId),
        }).detail,
        rules: rulesOf(
          manifest,
          compiled,
          eventId,
          decidingRuleIds(explanations, answer, start, otherStart),
        ),
      };
    });
}

/**
 * What `eventOrderFrom` answers, from a plan already made: how the rules order the start of one
 * event against the events near it (the events a rule links it to, and the ones just before and
 * after it in the life of each who took part), and the rules that decide each answer. A
 * `before` or `after` is the strict chain of rules, `same_time` the two chains that hold it, and
 * `unknown` has no rule: the rules do not decide it and nothing is guessed in its place (plan
 * 1.5). Like the bounds, it answers only for an event of the next release and while the plan is
 * `ready`.
 */
export function eventOrderOfPlan(plan: ReleasePlan, query: EventOrderQuery): EventOrderResponse {
  if (plan.status === 'blocked') {
    return { status: 'unavailable', reason: plan.outcome.reason };
  }
  const { manifest, compiled, solved } = plan;
  if (!manifest.events.some(({ row }) => row.id === query.eventId)) {
    return { status: 'draft' };
  }
  return eventOrderResponseSchema.parse({
    status: 'available',
    related: relatedOrder(manifest, compiled, solved, query.eventId),
  });
}

/** `GET /author/event-order`: the same plan as a publish and the live check (M29), never a public route. */
export async function eventOrderFrom(
  repos: ReleaseRepos,
  query: EventOrderQuery,
): Promise<EventOrderResponse> {
  return eventOrderOfPlan(await planRelease(repos), query);
}

export function readAuthorEventOrder(
  db: SessionClient,
  query: EventOrderQuery,
): Promise<EventOrderResponse> {
  return eventOrderFrom(createRepositories(db), query);
}
