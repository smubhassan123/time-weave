import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { checkAssignment, findArrangement } from './assignment';
import type { Assignment } from './assignment';
import { compileRules } from './compile';
import { ORIGIN } from './points';
import { compareRational, parseRational, rationalFraction } from './rational';
import type { Rational } from './rational';
import type { EndpointWindow } from './result';
import { solve } from './solve';
import { fixtures } from './testing/fixtures';
import { compiledOf, compileEdgeSpecs as edgeSpecs } from './testing/graphs';
import { input } from './testing/input';
import type { CompileInput, CompileOutput } from './types';

const compile = (extra: Partial<CompileInput>): CompileOutput =>
  compileRules(input({ events: [], ...extra }));

const assign = (values: Record<string, string>): Assignment =>
  new Map(Object.entries(values).map(([id, text]) => [id, parseRational(text)]));

/** 0 <= X < Y <= 1 (plan 8.7). */
const unit = compile(fixtures.openUnitInterval);

describe('the midpoint of the windows (plan 8.7)', () => {
  it('is the same for X and Y, and the checker rejects it for the order rule', () => {
    const group = solve(unit).groups[0];
    const windows =
      group?.status === 'consistent' ? group.windows : new Map<string, EndpointWindow>();
    // X is in [0, 1) and Y in (0, 1]: the same midpoint, 1/2, which breaks `X < Y`.
    for (const [id, lowerInclusive, upperInclusive] of [
      ['x:start', true, false],
      ['y:start', false, true],
    ] as const) {
      expect(windows.get(id)).toEqual({
        lower: parseRational('0'),
        lowerInclusive,
        upper: parseRational('1'),
        upperInclusive,
      });
    }
    const midpoint = assign({ 'x:start': '0.5', 'x:end': '0.5', 'y:start': '0.5', 'y:end': '0.5' });
    expect(checkAssignment(unit, midpoint)).toEqual(['order']);
  });

  it('accepts the engine witness, which keeps X strictly before Y inside both windows', () => {
    const witness = findArrangement(unit, solve(unit));
    expect(witness).not.toBeNull();
    if (witness === null) {
      return;
    }
    expect(checkAssignment(unit, witness)).toEqual([]);
    const at = (id: string): Rational => witness.get(id) ?? parseRational('-1');
    expect(compareRational(at('x:start'), at('y:start'))).toBe(-1);
    expect(compareRational(at('x:start'), parseRational('0'))).toBeGreaterThanOrEqual(0);
    expect(compareRational(at('y:start'), parseRational('1'))).toBeLessThanOrEqual(0);
    // Momentary events: both points of an event are one value.
    expect(at('x:start')).toEqual(at('x:end'));
  });
});

describe('checkAssignment', () => {
  it('names each rule an assignment breaks, strict edges strictly', () => {
    const valid = {
      'x:start': '10',
      'x:end': '10',
      'known:start': '100',
      'known:end': '100',
    };
    const openBounds = compile(fixtures.openBounds);
    expect(checkAssignment(openBounds, assign(valid))).toEqual([]);
    // `x` before `known` is strict: equal is not before.
    expect(
      checkAssignment(openBounds, assign({ ...valid, 'x:start': '100', 'x:end': '100' })),
    ).toEqual(['order']);
    // The date is exactly 100: 101 breaks it, and "known after x" still holds.
    expect(
      checkAssignment(openBounds, assign({ ...valid, 'known:start': '101', 'known:end': '101' })),
    ).toEqual(['known-at']);
  });

  it('breaks a built-in rule too: a momentary event has one value, a duration positive length', () => {
    const momentaryPair = compile(fixtures.openBounds);
    expect(
      checkAssignment(
        momentaryPair,
        assign({ 'x:start': '1', 'x:end': '2', 'known:start': '100', 'known:end': '100' }),
      ),
    ).toEqual(['builtin:momentary:x']);
    const durations = compile(fixtures.containment);
    const flat = assign({
      'inner:start': '5',
      'inner:end': '5',
      'outer:start': '0',
      'outer:end': '100',
    });
    expect(checkAssignment(durations, flat)).toEqual(['builtin:positive:inner']);
  });

  it('treats a missing or unknown value as an error, not a guess', () => {
    const all = { 'x:start': '0', 'x:end': '0', 'y:start': '1', 'y:end': '1' };
    expect(checkAssignment(unit, assign(all))).toEqual([]);
    expect(() => checkAssignment(unit, assign({ 'x:start': '0.5' }))).toThrow(RangeError);
    expect(() => checkAssignment(unit, assign({ ...all, 'z:start': '0' }))).toThrow(RangeError);
    // The origin is the fixed zero, never an assigned value.
    expect(() => checkAssignment(unit, assign({ ...all, [ORIGIN]: '0' }))).toThrow(RangeError);
  });
});

describe('findArrangement', () => {
  it('is a valid relative arrangement for a group no date anchors', () => {
    const floating = compile(fixtures.unanchoredBranching);
    const witness = findArrangement(floating, solve(floating));
    expect(witness && checkAssignment(floating, witness)).toEqual([]);
    expect(witness?.size).toBe(floating.points.length);
  });

  it('has nothing to show for an inconsistent compile', () => {
    for (const fixture of [fixtures.strictContradiction, fixtures.inconsistentBesideConsistent]) {
      const compiled = compile(fixture);
      expect(findArrangement(compiled, solve(compiled))).toBeNull();
    }
  });

  it('passes the checker on every hand fixture that is consistent, and is null on the rest', () => {
    for (const [name, fixture] of Object.entries(fixtures)) {
      const compiled = compile(fixture);
      const result = solve(compiled);
      const witness = findArrangement(compiled, result);
      expect(witness === null, name).toBe(
        !result.publishable && result.groups.some((g) => g.status === 'inconsistent'),
      );
      if (witness !== null) {
        expect(checkAssignment(compiled, witness), name).toEqual([]);
      }
    }
  });

  it('writes exact numerator and denominator strings', () => {
    expect(rationalFraction(parseRational('-1.5'))).toEqual({ numerator: '-3', denominator: '2' });
  });

  it('gives a passing witness inside every window, for any consistent graph', () => {
    fc.assert(
      fc.property(edgeSpecs, (specs) => {
        const compiled = compiledOf(specs);
        const result = solve(compiled);
        const witness = findArrangement(compiled, result);
        if (!result.publishable) {
          expect(witness).toBeNull();
          return;
        }
        expect(witness).not.toBeNull();
        if (witness === null) {
          return;
        }
        expect(checkAssignment(compiled, witness)).toEqual([]);
        for (const group of result.groups) {
          if (group.status !== 'consistent') {
            continue;
          }
          for (const [id, window] of group.windows) {
            const value = witness.get(id) ?? parseRational('0');
            if (window.lower !== null) {
              const order = compareRational(window.lower, value);
              expect(order < 0 || (order === 0 && window.lowerInclusive)).toBe(true);
            }
            if (window.upper !== null) {
              const order = compareRational(value, window.upper);
              expect(order < 0 || (order === 0 && window.upperInclusive)).toBe(true);
            }
          }
        }
      }),
      { numRuns: 400 },
    );
  });
});
