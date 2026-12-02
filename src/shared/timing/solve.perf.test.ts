import { describe, expect, it } from 'vitest';

import { compileRules } from './compile';
import { findPotential } from './potential';
import { solve } from './solve';
import { decided } from './testing/decided';
import { before, endpointDateAt, ref } from './testing/rules';
import { eventId, syntheticInput } from './testing/synthetic';
import type { CompileInput, CompileOutput, Group } from './types';

/**
 * The live-checking budget (M17), on the synthetic 500-event, 50-entity dataset. The README
 * lists what a development machine measures: a full solve of about 9 ms (20 to 25 ms on a cold
 * first run), and a single-rule edit of about 10 ms including the recompile. The budgets leave
 * 10x that, so a slow CI machine passes and a real regression does not.
 */
const FULL_SOLVE_BUDGET_MS = 500;
const EDIT_BUDGET_MS = 100;

const dataset = syntheticInput({ events: 500, entities: 50 });
const compiled = compileRules(dataset);

/** The fastest of a few runs: the least disturbed by the machine. */
function bestOf(runs: number, run: () => unknown): number {
  const times: number[] = [];
  for (let i = 0; i < runs; i += 1) {
    const started = performance.now();
    run();
    times.push(performance.now() - started);
  }
  return times.reduce((a, b) => (a < b ? a : b));
}

const withRules = (rules: CompileInput['rules']): CompileInput => ({ ...dataset, rules });
const without = (id: string) => dataset.rules.filter((rule) => rule.id !== id);

/** The hidden timeline puts `ev-0200` at day 2000, so this date is consistent and exact. */
const exactDate = '172800000';

/** One rule added, one removed, and one tightened: three kinds of live edit. */
const edits: Record<string, CompileInput> = {
  'adds a before rule': withRules([
    ...dataset.rules,
    { id: 'extra', rule: before(eventId(100), eventId(103)) },
  ]),
  'removes a rule': withRules(without('before-0100')),
  'tightens a date': withRules([
    ...without('date-0200'),
    {
      id: 'date-0200',
      rule: endpointDateAt(ref(eventId(200), 'start'), {
        lower: exactDate,
        lowerInclusive: true,
        upper: exactDate,
        upperInclusive: true,
      }),
    },
  ]),
};

function largest(output: CompileOutput): Group {
  const [group] = [...output.groups].sort((a, b) => b.eventIds.length - a.eventIds.length);
  if (group === undefined) {
    throw new Error('no groups');
  }
  return group;
}

describe('synthetic 500-event, 50-entity dataset', () => {
  const full = solve(compiled);

  it('is one dominant consistent group', () => {
    expect(dataset.events).toHaveLength(500);
    expect(dataset.entities).toHaveLength(50);
    expect(largest(compiled).eventIds.length).toBeGreaterThan(400);
    expect(full.publishable).toBe(true);
  });

  it('solves in full within the budget', () => {
    expect(bestOf(5, () => solve(compiled))).toBeLessThan(FULL_SOLVE_BUDGET_MS);
  });

  for (const [name, edited] of Object.entries(edits)) {
    describe(`an edit that ${name}`, () => {
      it('is checked within the budget, and agrees with a full solve', () => {
        expect(bestOf(5, () => solve(compileRules(edited), full))).toBeLessThan(EDIT_BUDGET_MS);
        const recompiled = compileRules(edited);
        expect(decided(solve(recompiled, full))).toEqual(decided(solve(recompiled)));
      });

      it('repairs the potential with less work than a full pass', () => {
        const group = largest(compileRules(edited));
        const nodes = compiled.points.map((point) => point.id);
        const cold = findPotential(nodes, group.edges);
        const warm = findPotential(nodes, group.edges, full.potential);
        if (cold.status !== 'feasible' || warm.status !== 'feasible') {
          throw new Error('expected a consistent dataset');
        }
        expect(warm.updates).toBeLessThan(cold.updates / 4);
      });
    });
  }
});
