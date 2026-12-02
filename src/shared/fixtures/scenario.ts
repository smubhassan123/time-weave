import { starterRoles } from '@/shared/conventions';
import type { RoleTimingProperty } from '@/shared/model';

import type { Fixture, FixtureRule, ScenarioInput } from './types';

/** Every rule a fixture mentions: the input's, and those an edit replaces or adds. */
export function rulesOf(fixture: Fixture): FixtureRule[] {
  return [
    ...fixture.input.rules,
    ...(fixture.afterEdit?.replaceRules ?? []),
    ...(fixture.afterEdit?.addRules ?? []),
  ];
}

/** The scenario after the fixture's edit: replaced rules keep their id, removed ones are gone. */
export function editedInput(fixture: Fixture): ScenarioInput | null {
  const edit = fixture.afterEdit;
  if (edit === undefined) {
    return null;
  }
  const removed = new Set(edit.removeRuleIds ?? []);
  const replaced = new Map((edit.replaceRules ?? []).map((rule) => [rule.id, rule]));
  const kept = fixture.input.rules
    .filter((rule) => !removed.has(rule.id))
    .map((rule) => replaced.get(rule.id) ?? rule);
  return { ...fixture.input, rules: [...kept, ...(edit.addRules ?? [])] };
}

/** The timing property of every role a fixture uses: the conventions' starter roles. */
export const roleProperties: ReadonlyMap<string, RoleTimingProperty> = new Map(
  starterRoles.map((role) => [role.key, role.timingProperty]),
);
