import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { compileRules } from './compile';
import { groupEvents } from './groups';
import { createOccupancy } from './occupancy';
import type { OccupancyQueries } from './occupancy';
import { ORIGIN } from './points';
import { negateRational, parseRational } from './rational';
import { solveReference } from './reference';
import { toNumrange, toNumrangeBounds } from './result';
import { solve } from './solve';
import { fixtures } from './testing/fixtures';
import { compileEdgeSpecs, compiledOf } from './testing/graphs';
import { input } from './testing/input';
import { before, endpointDateAt, occurrenceDateAt, ref } from './testing/rules';
import type { DateBound } from './testing/rules';
import type { CompileInput, CompileOutput, Edge } from './types';
import { weight } from './weight';

/** A bound written as interval text: `[0, 10)`, `(0, 10]`, `[5, 5]`. */
function bound(text: string): DateBound {
  const match = /^([[(])(-?\d+), (-?\d+)([\])])$/.exec(text);
  if (match === null) {
    throw new Error(`Not an interval: ${text}`);
  }
  return {
    lower: match[2] ?? '',
    lowerInclusive: match[1] === '[',
    upper: match[3] ?? '',
    upperInclusive: match[4] === ']',
  };
}

const compile = (extra: Partial<CompileInput>): CompileOutput =>
  compileRules(input({ events: [], ...extra }));

/** One duration `d` with the given start and end windows (`null`: no date on that side). */
function durationOf(start: string | null, end: string | null) {
  const rules = [
    ...(start === null
      ? []
      : [{ id: 'start', rule: endpointDateAt(ref('d', 'start'), bound(start)) }]),
    ...(end === null ? [] : [{ id: 'end', rule: endpointDateAt(ref('d', 'end'), bound(end)) }]),
  ];
  const compiled = compile({ events: [{ id: 'd', kind: 'duration' }], rules });
  return createOccupancy(compiled, solve(compiled));
}

/** The extent and core as the interval text of `bound`, with `inf` for an unbounded side. */
function shown(queries: OccupancyQueries, eventId = 'd') {
  const { possibleExtent, definiteCore } = queries.occupancy(eventId);
  const text = (window: typeof possibleExtent): string => {
    const { lower, upper } = toNumrangeBounds(window);
    return `${window.lowerInclusive ? '[' : '('}${lower ?? '-inf'}, ${upper ?? 'inf'}${window.upperInclusive ? ']' : ')'}`;
  };
  return {
    extent: text(possibleExtent),
    core: definiteCore === null ? 'empty' : text(definiteCore),
  };
}

describe('possible extent and definite core of a duration (plan 10.4)', () => {
  it('has a positive core from the latest start to the earliest end', () => {
    // The earliest end (20) is attainable, so some actual end is 20 and the core excludes it.
    expect(shown(durationOf('[0, 10]', '[20, 30]'))).toEqual({
      extent: '[0, 30)',
      core: '[10, 20)',
    });
  });

  it('includes the core upper end only when no end attains the infimum', () => {
    expect(shown(durationOf('[0, 10]', '(20, 30]'))).toEqual({
      extent: '[0, 30)',
      core: '[10, 20]',
    });
  });

  it('is empty when the latest start is after the earliest end', () => {
    expect(shown(durationOf('[0, 30]', '[10, 40]'))).toEqual({ extent: '[0, 40)', core: 'empty' });
  });

  it('is one instant when the bounds meet and no end attains the infimum', () => {
    expect(shown(durationOf('[0, 10]', '(10, 20]'))).toEqual({
      extent: '[0, 20)',
      core: '[10, 10]',
    });
    // An excluded latest start does not change it: every start is still at or before 10.
    expect(shown(durationOf('[0, 10)', '(10, 20]')).core).toBe('[10, 10]');
  });

  it('is empty when the bounds meet and the earliest end is attainable', () => {
    expect(shown(durationOf('[0, 10]', '[10, 20]')).core).toBe('empty');
    expect(shown(durationOf('[0, 10)', '[10, 20]')).core).toBe('empty');
  });

  it('includes the lower end of the extent only when the earliest start is attainable', () => {
    expect(shown(durationOf('[0, 10]', '[20, 30]')).extent).toBe('[0, 30)');
    expect(shown(durationOf('(0, 10]', '[20, 30]')).extent).toBe('(0, 30)');
    // The upper end is always excluded, even when the end window includes its supremum.
    expect(shown(durationOf('[0, 10]', '[20, 30)')).extent).toBe('[0, 30)');
  });

  it('keeps the extent open, and has no core, when a needed bound is missing', () => {
    // Nothing bounds the end above: the extent is open above. The latest start (10) is past the
    // earliest end (after 0), so there is no core either.
    expect(shown(durationOf('[0, 10]', null))).toEqual({ extent: '[0, inf)', core: 'empty' });
    expect(shown(durationOf(null, '[20, 30]'))).toEqual({ extent: '(-inf, 30)', core: 'empty' });
    expect(shown(durationOf(null, null))).toEqual({ extent: '(-inf, inf)', core: 'empty' });

    // `o` ends before `d` starts: `d` has no latest start, so there is no core, however late.
    const late = compile({
      events: [
        { id: 'd', kind: 'duration' },
        { id: 'o', kind: 'momentary' },
      ],
      rules: [
        { id: 'o-in', rule: occurrenceDateAt('o', bound('[0, 5]')) },
        { id: 'o-d', rule: before('o', 'd') },
      ],
    });
    const lateQueries = createOccupancy(late, solve(late));
    expect(lateQueries.occupancy('d').definiteCore).toBeNull();
    expect(shown(lateQueries)).toEqual({ extent: '(0, inf)', core: 'empty' });

    // `d` ends before `o` starts: `d` has no earliest end, so there is no core either.
    const early = compile({
      events: [
        { id: 'd', kind: 'duration' },
        { id: 'o', kind: 'momentary' },
      ],
      rules: [
        { id: 'o-in', rule: occurrenceDateAt('o', bound('[20, 30]')) },
        { id: 'd-o', rule: before('d', 'o') },
      ],
    });
    expect(shown(createOccupancy(early, solve(early)))).toEqual({
      extent: '(-inf, 30)',
      core: 'empty',
    });
  });

  it('writes the core as the model range, `empty` when there is none', () => {
    const core = durationOf('[0, 10]', '[20, 30]').occupancy('d').definiteCore;
    expect(toNumrange(core)).toEqual({
      lower: '10',
      lowerInclusive: true,
      upper: '20',
      upperInclusive: false,
    });
    expect(toNumrange(null)).toEqual({ empty: true });
  });
});

describe('a momentary event and an ongoing lifespan', () => {
  it('uses the occurrence window directly for a momentary event', () => {
    const compiled = compile({
      events: [
        { id: 'm', kind: 'momentary' },
        { id: 'k', kind: 'momentary' },
      ],
      rules: [
        { id: 'm-in', rule: occurrenceDateAt('m', bound('[0, 10)')) },
        { id: 'k-at', rule: occurrenceDateAt('k', bound('[5, 5]')) },
      ],
    });
    const queries = createOccupancy(compiled, solve(compiled));
    // Both ends of the window are the event's own: the upper end is not excluded as a duration's is.
    expect(shown(queries, 'm')).toEqual({ extent: '[0, 10)', core: 'empty' });
    // Only an exact instant is definitely occupied.
    expect(shown(queries, 'k')).toEqual({ extent: '[5, 5]', core: '[5, 5]' });
  });

  it('never ends for an ongoing lifespan: open above, with a core from the latest start', () => {
    const compiled = compile({
      events: [{ id: 'life', kind: 'duration' }],
      entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
      rules: [{ id: 'born', rule: endpointDateAt(ref('life', 'start'), bound('[0, 10]')) }],
    });
    const queries = createOccupancy(compiled, solve(compiled));
    expect(shown(queries, 'life')).toEqual({ extent: '[0, inf)', core: '[10, inf)' });
    expect(queries.possiblyActive('life', parseRational('1000'), parseRational('2000'))).toBe(true);
    expect(queries.definitelyOverlaps('life', parseRational('1000'), parseRational('2000'))).toBe(
      true,
    );
    expect(queries.possiblyActive('life', parseRational('-9'), parseRational('0'))).toBe(false);
  });

  it('refuses an unknown event, and an event of an inconsistent group', () => {
    expect(() => durationOf('[0, 10]', '[20, 30]').occupancy('nowhere')).toThrow(RangeError);
    const broken = compile(fixtures.floatingCycle);
    expect(() => createOccupancy(broken, solve(broken)).occupancy('a')).toThrow(RangeError);
  });
});

describe('window queries on a half-open window (plan 9.4)', () => {
  const at = parseRational;
  // Starts in days 0 to 30 and ends in days 10 to 39 (the fixture's D), in whole numbers.
  const d = durationOf('[0, 30]', '[10, 39]');

  it('is possibly active when some feasible occupancy overlaps, and definitely when all do', () => {
    // Every feasible occupancy overlaps 5 to 35, though no instant is in all of them.
    expect([
      d.possiblyActive('d', at('5'), at('35')),
      d.definitelyOverlaps('d', at('5'), at('35')),
    ]).toEqual([true, true]);
    expect([
      d.possiblyActive('d', at('12'), at('18')),
      d.definitelyOverlaps('d', at('12'), at('18')),
    ]).toEqual([true, false]);
    expect([
      d.possiblyActive('d', at('50'), at('60')),
      d.definitelyOverlaps('d', at('50'), at('60')),
    ]).toEqual([false, false]);
  });

  it('respects the half-open window and the exclusive end of an occupancy', () => {
    const closed = durationOf('[0, 10]', '[20, 30]');
    // The latest end is 30 and an occupancy [s, 30) does not contain 30: [30, 40) is missed.
    expect(closed.possiblyActive('d', at('30'), at('40'))).toBe(false);
    expect(closed.possiblyActive('d', at('29'), at('30'))).toBe(true);
    // The earliest start is 0: the window [-5, 0) ends exactly where it begins.
    expect(closed.possiblyActive('d', at('-5'), at('0'))).toBe(false);
    expect(closed.possiblyActive('d', at('-5'), at('1'))).toBe(true);
    // Every start is at most 10, so a window ending at 10 is not definitely overlapped
    // when 10 is attained, and is when it is excluded.
    expect(closed.definitelyOverlaps('d', at('0'), at('10'))).toBe(false);
    expect(durationOf('[0, 10)', '[20, 30]').definitelyOverlaps('d', at('0'), at('10'))).toBe(true);
    // Every end is at least 20: a window starting at 20 is overlapped only if no end is 20.
    expect(closed.definitelyOverlaps('d', at('20'), at('25'))).toBe(false);
    expect(durationOf('[0, 10]', '(20, 30]').definitelyOverlaps('d', at('20'), at('25'))).toBe(
      true,
    );
  });

  it('puts a momentary event in `[from, to)`', () => {
    const compiled = compile({
      events: [{ id: 'm', kind: 'momentary' }],
      rules: [{ id: 'm-in', rule: occurrenceDateAt('m', bound('[0, 10]')) }],
    });
    const queries = createOccupancy(compiled, solve(compiled));
    expect(queries.possiblyActive('m', at('10'), at('20'))).toBe(true);
    expect(queries.possiblyActive('m', at('11'), at('20'))).toBe(false);
    expect(queries.possiblyActive('m', at('-5'), at('0'))).toBe(false);
    expect(queries.definitelyOverlaps('m', at('0'), at('11'))).toBe(true);
    expect(queries.definitelyOverlaps('m', at('0'), at('10'))).toBe(false);
    expect(queries.definitelyOverlaps('m', at('1'), at('20'))).toBe(false);
  });

  it('rejects an empty or backwards window', () => {
    expect(() => d.possiblyActive('d', at('5'), at('5'))).toThrow(RangeError);
    expect(() => d.definitelyOverlaps('d', at('6'), at('5'))).toThrow(RangeError);
  });

  it('uses every rule at once, such as a duration that ties the end to the start', () => {
    // The event starts in 0 to 100 and lasts 1 to 2 seconds, so its end is at most 102.
    const compiled = compile({
      events: [{ id: 'd', kind: 'duration' }],
      rules: [
        { id: 'start', rule: endpointDateAt(ref('d', 'start'), bound('[0, 100]')) },
        {
          id: 'last',
          rule: {
            kind: 'duration',
            eventA: { eventId: 'd' },
            definition: { unit: 'seconds', min: '1', max: '2' },
            definitionSchemaVersion: 1,
            originalText: null,
            normalizationState: 'not_required',
            normalizationPolicyVersion: null,
            sourceCalendar: null,
            sourcePrecision: null,
            yearCountForm: null,
          },
        },
      ],
    });
    const queries = createOccupancy(compiled, solve(compiled));
    expect(queries.possiblyActive('d', at('101'), at('160'))).toBe(true);
    expect(queries.possiblyActive('d', at('102'), at('160'))).toBe(false);
  });
});

describe('window queries on random graphs', () => {
  /** The compile with extra edges: asking the reference closure whether they are consistent. */
  function consistentWith(compiled: CompileOutput, extra: Edge[]): boolean {
    const edges = [...compiled.edges, ...extra];
    const result = solveReference({
      ...compiled,
      edges,
      groups: groupEvents(compiled.points, edges),
    });
    return result.groups.every((group) => group.status === 'consistent');
  }

  it('matches the reference solver, and a definite overlap is also a possible one', () => {
    fc.assert(
      fc.property(
        compileEdgeSpecs,
        fc.integer({ min: 0, max: 5 }),
        fc.integer({ min: -15, max: 15 }),
        fc.integer({ min: 1, max: 20 }),
        (specs, which, from, width) => {
          const compiled = compiledOf(specs);
          const result = solve(compiled);
          if (!result.publishable) {
            return;
          }
          const eventId = `e${String(which)}`;
          // The random points have no built-in rules: these events are plain durations.
          const queries = createOccupancy({ ...compiled, rules: [] }, result);
          const [lo, hi] = [parseRational(String(from)), parseRational(String(from + width))];
          const start = `${eventId}:start`;
          const end = `${eventId}:end`;
          const asked: Edge[] = [
            { from: ORIGIN, to: start, weight: weight(hi, true), ruleId: 'q' },
            { from: end, to: ORIGIN, weight: weight(negateRational(lo), true), ruleId: 'q' },
          ];
          const possibly = queries.possiblyActive(eventId, lo, hi);
          expect(possibly).toBe(consistentWith(compiled, asked));
          if (queries.definitelyOverlaps(eventId, lo, hi)) {
            expect(possibly).toBe(true);
          }
          // A definite overlap means no feasible occupancy misses the window.
          const missesBefore: Edge[] = [
            { from: start, to: ORIGIN, weight: weight(negateRational(hi), false), ruleId: 'q' },
          ];
          const missesAfter: Edge[] = [
            { from: ORIGIN, to: end, weight: weight(lo, false), ruleId: 'q' },
          ];
          expect(queries.definitelyOverlaps(eventId, lo, hi)).toBe(
            !consistentWith(compiled, missesBefore) && !consistentWith(compiled, missesAfter),
          );
        },
      ),
      { numRuns: 300 },
    );
  });
});
