import 'server-only';

import { canonicalJson, hashJson } from '@/server/helpers/canonical-hash';
import { assertNever, compareText } from '@/shared/helpers';
import type { TimingRule } from '@/shared/model';
import { formatRational } from '@/shared/timing';
import type { CompileOutput, CompiledRule, Edge, Group } from '@/shared/timing';

/**
 * The part of a rule that decides its bounds: its kind, its events and endpoints, and either
 * its normalized date bound or its definition. The author's original date, its wording, and
 * its sources never decide a bound, so they are not here.
 */
function timingOf(rule: TimingRule) {
  const { kind, eventA, definition, normalizationState } = rule;
  const eventB = 'eventB' in rule ? rule.eventB : null;
  if ('bound' in definition) {
    return { kind, eventA, state: normalizationState, bound: definition.bound };
  }
  return {
    kind,
    eventA,
    eventB,
    definition,
    sourceCalendar: rule.sourceCalendar,
    yearCountForm: rule.yearCountForm,
  };
}

function timingOfCompiled(rule: CompiledRule, all: ReadonlyMap<string, CompiledRule>): unknown {
  switch (rule.kind) {
    case 'author':
      return { id: rule.id, ...timingOf(rule.rule) };
    case 'envelope': {
      const author = all.get(rule.authorRuleId);
      return {
        id: rule.id,
        kind: rule.kind,
        author: author?.kind === 'author' ? timingOf(author.rule) : null,
      };
    }
    case 'momentary':
    case 'positive':
    case 'implied':
      return rule;
    default:
      return assertNever(rule);
  }
}

function edgeOf(edge: Edge) {
  return {
    from: edge.from,
    to: edge.to,
    value: formatRational(edge.weight.value),
    strict: Number(edge.weight.strict),
    ruleId: edge.ruleId,
  };
}

/** The points of a group's events, sorted by id. */
export function groupPoints(compiled: CompileOutput, group: Group) {
  const eventIds = new Set(group.eventIds);
  return compiled.points
    .filter((point) => eventIds.has(point.eventId))
    .map((point) => ({ id: point.id, eventId: point.eventId, endpoint: point.endpoint }))
    .sort((a, b) => compareText(a.id, b.id));
}

/**
 * The input hash of one group (plan 8.4 step 7): a SHA-256 of its points, its edges, and the
 * timing part of every rule that owns an edge. It is built from stable ids and never from
 * titles, bodies, headlines, narratives, sources, or revision numbers, so editing those leaves
 * it unchanged and the stored result is reused. Points, edges, and rules are sorted, so the
 * order the builder read its input in changes nothing.
 */
export function groupInputHash(compiled: CompileOutput, group: Group): string {
  const points = groupPoints(compiled, group);
  const edges = group.edges
    .map(edgeOf)
    .sort((a, b) => compareText(canonicalJson(a), canonicalJson(b)));
  const all = new Map(compiled.rules.map((rule) => [rule.id, rule]));
  const ruleIds = [...new Set(group.edges.map((edge) => edge.ruleId))].sort(compareText);
  const rules = ruleIds.map((id) => {
    const rule = all.get(id);
    return rule === undefined ? { id } : timingOfCompiled(rule, all);
  });
  return hashJson({ points, edges, rules });
}
