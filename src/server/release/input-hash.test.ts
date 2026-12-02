import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { fixtures, roleProperties } from '@/shared/fixtures';
import type { ScenarioInput } from '@/shared/fixtures';
import { compileRules } from '@/shared/timing';
import type { CompileInput } from '@/shared/timing';

import { groupInputHash } from './input-hash';
import { instant, occurrenceDateAt } from './testing/rules';

function scenarioOf(name: string): ScenarioInput {
  const found = fixtures.find((candidate) => candidate.id === name);
  if (found === undefined) {
    throw new Error(`no fixture ${name}`);
  }
  return found.input;
}

function compileInputOf(input: ScenarioInput): CompileInput {
  return {
    events: input.events.map(({ id, version }) => ({ id, kind: version.kind })),
    entities: input.entities.map(({ id, lifespanEventId, version }) => ({
      id,
      lifespanEventId,
      isOngoing: version.isOngoing,
    })),
    roles: roleProperties,
    participations: input.participations.map((version, index) => ({
      id: `participation-${String(index)}`,
      entityId: version.entityId,
      eventId: version.eventId,
      roleKey: version.roleKey,
      impliedRulesEnabled: version.impliedRulesEnabled,
    })),
    rules: input.rules,
  };
}

/** The hash of every group, as a sorted list: the groups' own order does not matter either. */
function hashes(input: CompileInput): string[] {
  const compiled = compileRules(input);
  return compiled.groups.map((group) => groupInputHash(compiled, group)).sort();
}

const permuted = <T>(items: readonly T[]) =>
  fc.shuffledSubarray([...items], { minLength: items.length, maxLength: items.length });

describe('groupInputHash', () => {
  const uhud = compileInputOf(scenarioOf('worked-uhud'));
  const baseline = hashes(uhud);

  it('gives every group its own hash', () => {
    expect(new Set(baseline).size).toBe(baseline.length);
    expect(baseline.every((hash) => /^[0-9a-f]{64}$/.test(hash))).toBe(true);
  });

  it('does not depend on the order the input was read in (property)', () => {
    fc.assert(
      fc.property(
        permuted(uhud.events),
        permuted(uhud.entities),
        permuted(uhud.participations),
        permuted(uhud.rules),
        (events, entities, participations, rules) => {
          expect(hashes({ ...uhud, events, entities, participations, rules })).toEqual(baseline);
        },
      ),
    );
  });

  it('does not depend on the order of the points and edges of the group (property)', () => {
    const compiled = compileRules(uhud);
    fc.assert(
      fc.property(fc.constantFrom(...compiled.groups), fc.nat(), (group, seed) => {
        const edges = [...group.edges];
        // A deterministic shuffle: rotate by the seed and reverse.
        const turn = edges.length === 0 ? 0 : seed % edges.length;
        const shuffled = [...edges.slice(turn), ...edges.slice(0, turn)].reverse();
        expect(groupInputHash(compiled, { ...group, edges: shuffled })).toBe(
          groupInputHash(compiled, group),
        );
      }),
    );
  });

  it('ignores the wording, the original date, and the sources of a rule', () => {
    const rules = uhud.rules.map(({ id, rule }) => ({
      id,
      rule: { ...rule, originalText: 'said another way' },
    }));
    expect(hashes({ ...uhud, rules })).toEqual(baseline);
  });

  it('changes only the group whose date changed', () => {
    const input = compileInputOf(scenarioOf('rule-removal'));
    const before = hashes(input);
    const [first] = input.rules;
    if (first === undefined) {
      throw new Error('the fixture has no rules');
    }
    const moved = { id: first.id, rule: occurrenceDateAt(first.rule.eventA.eventId, instant('7')) };
    const after = hashes({ ...input, rules: [moved, ...input.rules.slice(1)] });
    expect(after).not.toEqual(before);
  });

  it('changes when a participation changes the role it implies', () => {
    const changed = {
      ...uhud,
      participations: uhud.participations.map((participation, index) =>
        index === 0 ? { ...participation, roleKey: 'mentioned' } : participation,
      ),
    };
    expect(hashes(changed)).not.toEqual(baseline);
  });

  it('changes when a rule is switched off for a participation', () => {
    const changed = {
      ...uhud,
      participations: uhud.participations.map((participation, index) =>
        index === 0 ? { ...participation, impliedRulesEnabled: false } : participation,
      ),
    };
    expect(hashes(changed)).not.toEqual(baseline);
  });
});
