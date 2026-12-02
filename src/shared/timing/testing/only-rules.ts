import { groupEvents } from '../groups';
import type { CompileOutput } from '../types';

/** The compile with only the edges of `ruleIds`: those rules solved alone. */
export function onlyRules(compiled: CompileOutput, ruleIds: readonly string[]): CompileOutput {
  const edges = compiled.edges.filter((edge) => ruleIds.includes(edge.ruleId));
  return {
    ...compiled,
    edges,
    rules: compiled.rules.filter((rule) => ruleIds.includes(rule.id)),
    groups: groupEvents(compiled.points, edges),
    pendingRuleIds: [],
  };
}
