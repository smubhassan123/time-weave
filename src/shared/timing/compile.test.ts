import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { RoleTimingProperty, TimingRule } from '@/shared/model';

import { COMPILER_VERSION, compileRules } from './compile';
import { ORIGIN } from './points';
import { formatRational } from './rational';
import {
  after,
  ageAtEvent,
  approximateDate,
  before,
  calendarYearsAfter,
  containment,
  duration,
  endpointDate,
  endpointOrder,
  equality,
  gap,
  occurrenceDate,
  pendingDate,
  ref,
  startsBefore,
} from './testing/rules';
import type { CompileInput, CompileOutput, Edge } from './types';

const ROLES = new Map<string, RoleTimingProperty>([
  ['exists', 'exists_during'],
  ['ends', 'ends_in_event'],
  ['begins', 'begins_in_event'],
  ['after', 'after_end'],
  ['none', 'none'],
]);

/** Two durations `e1` and `e2` and a momentary `m1`, plus whatever the test adds. */
function input(extra: Partial<CompileInput> = {}): CompileInput {
  return {
    events: [
      { id: 'e1', kind: 'duration' },
      { id: 'e2', kind: 'duration' },
      { id: 'm1', kind: 'momentary' },
    ],
    entities: [],
    roles: ROLES,
    participations: [],
    rules: [],
    ...extra,
  };
}

const show = (edge: Edge): string =>
  `${edge.from} -> ${edge.to} ${edge.weight.strict === 1n ? '<' : '<='} ${formatRational(edge.weight.value)}`;

/** The edges one compiled rule owns, in the order the compiler made them. */
const edgesOf = (out: CompileOutput, ...ruleIds: string[]): string[] =>
  out.edges.filter((edge) => ruleIds.includes(edge.ruleId)).map(show);

function compileOne(rule: TimingRule, extra: Partial<CompileInput> = {}): CompileOutput {
  return compileRules(input({ ...extra, rules: [{ id: 'r1', rule }] }));
}

const days = (min: string | null, max: string | null) => ({ unit: 'days' as const, min, max });

describe('COMPILER_VERSION', () => {
  it('is recorded as a string', () => {
    expect(COMPILER_VERSION).toBe('1');
  });
});

describe('plan 5.8 rule rows', () => {
  const rows: [string, TimingRule, string[]][] = [
    ['X before Y', before('e1', 'e2'), ['e2:start -> e1:end < 0']],
    ['X after Y', after('e1', 'e2'), ['e1:start -> e2:end < 0']],
    ['X starts before Y', startsBefore('e1', 'e2'), ['e2:start -> e1:start < 0']],
    [
      'X at or before Y',
      endpointOrder(ref('e1', 'end'), ref('e2', 'start'), false),
      ['e2:start -> e1:end <= 0'],
    ],
    [
      'same time',
      equality(ref('e1', 'start'), ref('e2', 'start')),
      ['e2:start -> e1:start <= 0', 'e1:start -> e2:start <= 0'],
    ],
    [
      'X meets Y',
      equality(ref('e1', 'end'), ref('e2', 'start')),
      ['e2:start -> e1:end <= 0', 'e1:end -> e2:start <= 0'],
    ],
    [
      'X contained in Y',
      containment('e1', 'e2'),
      ['e1:start -> e2:start <= 0', 'e2:end -> e1:end <= 0'],
    ],
    [
      'gap of 3 to 5 days',
      gap('e1', 'e2', days('3', '5')),
      ['e1:end -> e2:start <= 432000', 'e2:start -> e1:end <= -259200'],
    ],
    ['gap with no maximum', gap('e1', 'e2', days('1', null)), ['e2:start -> e1:end <= -86400']],
    ['gap with no minimum', gap('e1', 'e2', days(null, '2')), ['e1:end -> e2:start <= 172800']],
    [
      'duration in hours',
      duration('e1', { unit: 'hours', min: '1.5', max: '2' }),
      ['e1:start -> e1:end <= 7200', 'e1:end -> e1:start <= -5400'],
    ],
    [
      'duration in minutes',
      duration('e1', { unit: 'minutes', min: '30', max: null }),
      ['e1:end -> e1:start <= -1800'],
    ],
    [
      'duration in seconds',
      duration('e1', { unit: 'seconds', min: null, max: '0.5' }),
      ['e1:start -> e1:end <= 0.5'],
    ],
    [
      'endpoint date',
      endpointDate(ref('e1', 'end')),
      ['origin -> e1:end < -50', 'e1:end -> origin <= 100'],
    ],
    [
      'occurrence date of a momentary event',
      occurrenceDate('m1'),
      [
        'origin -> m1:start < -50',
        'm1:start -> origin <= 100',
        'origin -> m1:end < -50',
        'm1:end -> origin <= 100',
      ],
    ],
    [
      'age at event, Gregorian, completed year 1',
      ageAtEvent('e1', 'e2', 1, 'gregorian'),
      ['e1:start -> e2:start < 63158400', 'e2:start -> e1:start < -31449600'],
    ],
    [
      'N calendar years after, era form, Hijri, 3rd year',
      calendarYearsAfter(ref('e1', 'end'), ref('e2', 'start'), 3, 'hijri', 'era'),
      ['e1:end -> e2:start < 92275200', 'e2:start -> e1:end < -60739200'],
    ],
    [
      'N calendar years after, era form, Gregorian, 1st year (lower bound is before the anchor)',
      calendarYearsAfter(ref('e1', 'end'), ref('e2', 'start'), 1, 'gregorian', 'era'),
      ['e1:end -> e2:start < 31622400', 'e2:start -> e1:end < 86400'],
    ],
    [
      'N calendar years after, age form, matches age at event',
      calendarYearsAfter(ref('e1', 'start'), ref('e2', 'start'), 1, 'gregorian', 'age'),
      ['e1:start -> e2:start < 63158400', 'e2:start -> e1:start < -31449600'],
    ],
  ];

  it.each(rows)('%s', (_name, rule, expected) => {
    const out = compileOne(rule);
    expect(out.issues).toEqual([]);
    expect(edgesOf(out, 'r1', 'builtin:envelope:r1')).toEqual(expected);
  });

  it('keeps each edge on exactly one compiled rule, and the envelope apart from its author rule', () => {
    const out = compileOne(ageAtEvent('e1', 'e2', 1, 'gregorian'));
    expect(out.rules.filter((rule) => rule.id === 'r1').map((rule) => rule.kind)).toEqual([
      'author',
    ]);
    expect(out.rules).toContainEqual({
      id: 'builtin:envelope:r1',
      kind: 'envelope',
      authorRuleId: 'r1',
    });
    expect(edgesOf(out, 'r1')).toEqual([]);
  });

  it('uses the strict count 1 on a strict edge and 0 on a closed one', () => {
    const strict = compileOne(before('e1', 'e2')).edges.find((edge) => edge.ruleId === 'r1');
    const closed = compileOne(
      endpointOrder(ref('e1', 'end'), ref('e2', 'start'), false),
    ).edges.find((edge) => edge.ruleId === 'r1');
    expect(strict?.weight.strict).toBe(1n);
    expect(closed?.weight.strict).toBe(0n);
  });

  it('leaves a date rule with no bound as no edges, and lists it', () => {
    const out = compileRules(
      input({
        rules: [
          { id: 'approx', rule: approximateDate('m1') },
          { id: 'pending', rule: pendingDate(ref('e1', 'start')) },
          { id: 'dated', rule: endpointDate(ref('e2', 'start')) },
        ],
      }),
    );
    expect(out.issues).toEqual([]);
    expect(out.pendingRuleIds).toEqual(['approx', 'pending']);
    expect(edgesOf(out, 'approx', 'pending')).toEqual([]);
    expect(edgesOf(out, 'dated')).toHaveLength(2);
    expect(out.rules.filter((rule) => rule.kind === 'author').map((rule) => rule.id)).toEqual([
      'approx',
      'dated',
      'pending',
    ]);
  });
});

describe('built-in rules for events', () => {
  it('equates the two points of a momentary event', () => {
    const out = compileRules(input());
    expect(out.rules).toContainEqual({
      id: 'builtin:momentary:m1',
      kind: 'momentary',
      eventId: 'm1',
    });
    expect(edgesOf(out, 'builtin:momentary:m1')).toEqual([
      'm1:end -> m1:start <= 0',
      'm1:start -> m1:end <= 0',
    ]);
  });

  it('makes the start of a duration strictly before its end', () => {
    const out = compileRules(input());
    expect(edgesOf(out, 'builtin:positive:e1')).toEqual(['e1:end -> e1:start < 0']);
    expect(out.rules).toContainEqual({
      id: 'builtin:positive:e1',
      kind: 'positive',
      eventId: 'e1',
    });
  });

  it('gives a lifespan the same positivity rule: birth is strictly before death', () => {
    const out = compileRules(
      input({
        events: [{ id: 'life', kind: 'duration' }],
        entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
      }),
    );
    expect(edgesOf(out, 'builtin:positive:life')).toEqual(['life:end -> life:start < 0']);
    expect(out.points.map((point) => point.id)).toEqual(['life:start', 'life:end']);
  });

  it('gives an ongoing lifespan no end point and no positivity rule', () => {
    const out = compileRules(
      input({
        events: [{ id: 'life', kind: 'duration' }],
        entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
      }),
    );
    expect(out.points.map((point) => point.id)).toEqual(['life:start']);
    expect(out.rules).toEqual([]);
    expect(out.edges).toEqual([]);
    expect(out.issues).toEqual([]);
  });

  it('lists points as event ids and endpoints, and never lists the origin', () => {
    const out = compileRules(input());
    expect(out.points).toContainEqual({ id: 'm1:end', eventId: 'm1', endpoint: 'end' });
    expect(out.points.some((point) => point.id === ORIGIN)).toBe(false);
  });
});

describe('implied participation rules', () => {
  const base = {
    events: [
      { id: 'ev', kind: 'duration' as const },
      { id: 'life', kind: 'duration' as const },
    ],
    entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
  };
  const participation = (roleKey: string, impliedRulesEnabled = true) => ({
    participations: [{ id: 'pt', entityId: 'p', eventId: 'ev', roleKey, impliedRulesEnabled }],
  });
  const implied = (out: CompileOutput) => edgesOf(out, 'builtin:implied:pt');

  it.each([
    ['exists', ['ev:end -> life:start <= 0', 'life:end -> ev:start <= 0']],
    ['ends', ['life:end -> ev:start <= 0', 'ev:end -> life:end <= 0']],
    ['begins', ['life:start -> ev:start <= 0', 'ev:end -> life:start <= 0']],
    ['after', ['ev:start -> life:end <= 0']],
  ])('role %s produces exactly its plan 2.4 constraints, all non-strict', (roleKey, expected) => {
    const out = compileRules(input({ ...base, ...participation(roleKey) }));
    expect(out.issues).toEqual([]);
    expect(implied(out)).toEqual(expected);
  });

  it('names the rule after the participation and records its property', () => {
    const out = compileRules(input({ ...base, ...participation('ends') }));
    expect(out.rules).toContainEqual({
      id: 'builtin:implied:pt',
      kind: 'implied',
      participationId: 'pt',
      entityId: 'p',
      eventId: 'ev',
      property: 'ends_in_event',
    });
  });

  it('produces nothing for the none property', () => {
    const out = compileRules(input({ ...base, ...participation('none') }));
    expect(implied(out)).toEqual([]);
    expect(out.rules.some((rule) => rule.kind === 'implied')).toBe(false);
    expect(out.issues).toEqual([]);
  });

  it.each(['exists', 'ends', 'begins', 'after', 'none', 'unknown-role'])(
    'produces nothing when the participation switches implied rules off (%s)',
    (roleKey) => {
      const out = compileRules(input({ ...base, ...participation(roleKey, false) }));
      expect(implied(out)).toEqual([]);
      expect(out.rules.some((rule) => rule.kind === 'implied')).toBe(false);
      expect(out.issues).toEqual([]);
    },
  );

  it('works from a momentary event, whose two points are equal', () => {
    const out = compileRules(
      input({
        ...base,
        events: [...base.events, { id: 'mo', kind: 'momentary' }],
        participations: [
          { id: 'pt', entityId: 'p', eventId: 'mo', roleKey: 'ends', impliedRulesEnabled: true },
        ],
      }),
    );
    expect(implied(out)).toEqual(['life:end -> mo:start <= 0', 'mo:end -> life:end <= 0']);
  });

  describe('for an ongoing entity', () => {
    const ongoing = { ...base, entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }] };

    it('exists_during keeps only the half that needs no end, and that is not an error', () => {
      const out = compileRules(input({ ...ongoing, ...participation('exists') }));
      expect(out.issues).toEqual([]);
      expect(implied(out)).toEqual(['ev:end -> life:start <= 0']);
    });

    it('begins_in_event needs no end', () => {
      const out = compileRules(input({ ...ongoing, ...participation('begins') }));
      expect(out.issues).toEqual([]);
      expect(implied(out)).toHaveLength(2);
    });

    it.each(['ends', 'after'])('%s is rejected with missing_endpoint, once', (roleKey) => {
      const out = compileRules(input({ ...ongoing, ...participation(roleKey) }));
      expect(out.issues).toEqual([
        { code: 'missing_endpoint', sourceId: 'pt', eventId: 'life', endpoint: 'end' },
      ]);
      expect(implied(out)).toEqual([]);
      expect(out.rules.some((rule) => rule.kind === 'implied')).toBe(false);
    });
  });
});

describe('typed issues', () => {
  it('unknown_event: a rule, a participation, and an entity name an event that is not there', () => {
    const out = compileRules(
      input({
        entities: [{ id: 'p', lifespanEventId: 'nope', isOngoing: false }],
        participations: [
          { id: 'pt', entityId: 'p', eventId: 'e1', roleKey: 'exists', impliedRulesEnabled: true },
        ],
        rules: [{ id: 'r1', rule: before('e1', 'ghost') }],
      }),
    );
    expect(out.issues).toEqual([
      { code: 'unknown_event', sourceId: 'p', eventId: 'nope' },
      { code: 'unknown_event', sourceId: 'r1', eventId: 'ghost' },
      { code: 'unknown_event', sourceId: 'pt', eventId: 'nope' },
    ]);
    expect(
      out.edges.some((edge) => edge.ruleId === 'r1' || edge.ruleId === 'builtin:implied:pt'),
    ).toBe(false);
  });

  it('unknown_event: reports an unknown event once even when the rule needs both its points', () => {
    const out = compileOne(containment('e1', 'ghost'));
    expect(out.issues).toEqual([{ code: 'unknown_event', sourceId: 'r1', eventId: 'ghost' }]);
  });

  it('missing_endpoint: a rule on the end of an ongoing lifespan', () => {
    const out = compileRules(
      input({
        events: [
          { id: 'life', kind: 'duration' },
          { id: 'e1', kind: 'duration' },
        ],
        entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
        rules: [
          { id: 'r1', rule: before('life', 'e1') },
          { id: 'r2', rule: equality(ref('e1', 'start'), ref('life', 'end')) },
          { id: 'r3', rule: containment('e1', 'life') },
          { id: 'r4', rule: duration('life', days('1', null)) },
          { id: 'r5', rule: endpointDate(ref('life', 'end')) },
          { id: 'r6', rule: ageAtEvent('e1', 'life', 3, 'hijri') },
        ],
      }),
    );
    const missing = out.issues.filter((issue) => issue.code === 'missing_endpoint');
    expect(missing.map((issue) => issue.sourceId)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(out.rules.filter((rule) => rule.kind === 'author').map((rule) => rule.id)).toEqual([
      'r6',
    ]);
    expect(
      out.edges.filter((edge) => ['r1', 'r2', 'r3', 'r4', 'r5'].includes(edge.ruleId)),
    ).toEqual([]);
  });

  it('occurrence_window_on_duration: a duration has endpoint dates, not an occurrence window', () => {
    const out = compileOne(occurrenceDate('e1'));
    expect(out.issues).toEqual([
      { code: 'occurrence_window_on_duration', sourceId: 'r1', eventId: 'e1' },
    ]);
    expect(out.edges.some((edge) => edge.ruleId === 'r1')).toBe(false);
    expect(out.rules.some((rule) => rule.id === 'r1')).toBe(false);
  });

  it('unknown_role and unknown_entity', () => {
    const out = compileRules(
      input({
        entities: [{ id: 'p', lifespanEventId: 'e1', isOngoing: false }],
        participations: [
          { id: 'pt1', entityId: 'p', eventId: 'e2', roleKey: 'custom', impliedRulesEnabled: true },
          { id: 'pt2', entityId: 'q', eventId: 'e2', roleKey: 'exists', impliedRulesEnabled: true },
        ],
      }),
    );
    expect(out.issues).toEqual([
      { code: 'unknown_role', sourceId: 'pt1', roleKey: 'custom' },
      { code: 'unknown_entity', sourceId: 'pt2', entityId: 'q' },
    ]);
    expect(out.rules.some((rule) => rule.kind === 'implied')).toBe(false);
  });

  it('envelope_out_of_range: too many years, or an era counted from 0', () => {
    const out = compileRules(
      input({
        rules: [
          { id: 'r1', rule: ageAtEvent('e1', 'e2', 100_000, 'gregorian') },
          {
            id: 'r2',
            rule: calendarYearsAfter(ref('e1', 'start'), ref('e2', 'start'), 0, 'hijri', 'era'),
          },
        ],
      }),
    );
    expect(out.issues.map((issue) => [issue.code, issue.sourceId])).toEqual([
      ['envelope_out_of_range', 'r1'],
      ['envelope_out_of_range', 'r2'],
    ]);
    expect(out.edges.some((edge) => edge.ruleId.includes('r1') || edge.ruleId.includes('r2'))).toBe(
      false,
    );
    expect(out.rules.some((rule) => rule.kind === 'envelope')).toBe(false);
  });

  it('keeps compiling the other rules after a rejection', () => {
    const out = compileRules(
      input({
        rules: [
          { id: 'bad', rule: before('e1', 'ghost') },
          { id: 'good', rule: before('e1', 'e2') },
        ],
      }),
    );
    expect(out.issues).toHaveLength(1);
    expect(edgesOf(out, 'good')).toEqual(['e2:start -> e1:end < 0']);
  });
});

describe('groups', () => {
  const ids = (out: CompileOutput) => out.groups.map((group) => group.eventIds);

  it('puts every event in a group, alone when it has no rule', () => {
    expect(ids(compileRules(input()))).toEqual([['e1'], ['e2'], ['m1']]);
  });

  it('joins events through containment alone', () => {
    const out = compileOne(containment('e1', 'e2'));
    expect(ids(out)).toEqual([['e1', 'e2'], ['m1']]);
    expect(out.groups.map((group) => group.id)).toEqual(['e1', 'm1']);
  });

  it.each([
    ['order', before('e2', 'e1')],
    ['equality', equality(ref('e1', 'end'), ref('e2', 'start'))],
    ['gap', gap('e1', 'e2', days('1', null))],
    ['age', ageAtEvent('e1', 'e2', 2, 'julian')],
  ])('joins events through a %s rule', (_name, rule) => {
    expect(ids(compileOne(rule))).toEqual([['e1', 'e2'], ['m1']]);
  });

  it('keeps two unrelated dated events apart, each with its edges to the origin', () => {
    const out = compileRules(
      input({
        rules: [
          { id: 'd1', rule: endpointDate(ref('e1', 'start')) },
          { id: 'd2', rule: endpointDate(ref('e2', 'start')) },
        ],
      }),
    );
    expect(ids(out)).toEqual([['e1'], ['e2'], ['m1']]);
    const [first, second] = out.groups;
    expect(first?.edges.map((edge) => edge.ruleId)).toEqual(['builtin:positive:e1', 'd1', 'd1']);
    expect(second?.edges.map((edge) => edge.ruleId)).toEqual(['builtin:positive:e2', 'd2', 'd2']);
  });

  it('joins an entity lifespan and an event through a participation', () => {
    const out = compileRules(
      input({
        events: [
          { id: 'ev', kind: 'duration' },
          { id: 'life', kind: 'duration' },
          { id: 'other', kind: 'duration' },
        ],
        entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: false }],
        participations: [
          { id: 'pt', entityId: 'p', eventId: 'ev', roleKey: 'exists', impliedRulesEnabled: true },
        ],
      }),
    );
    expect(ids(out)).toEqual([['ev', 'life'], ['other']]);
  });

  it('does not join a participation whose implied rules are off or whose role is none', () => {
    const events = [
      { id: 'ev', kind: 'duration' as const },
      { id: 'life', kind: 'duration' as const },
    ];
    const entities = [{ id: 'p', lifespanEventId: 'life', isOngoing: false }];
    for (const [roleKey, impliedRulesEnabled] of [
      ['exists', false],
      ['none', true],
    ] as const) {
      const out = compileRules(
        input({
          events,
          entities,
          participations: [
            { id: 'pt', entityId: 'p', eventId: 'ev', roleKey, impliedRulesEnabled },
          ],
        }),
      );
      expect(ids(out)).toEqual([['ev'], ['life']]);
    }
  });

  it('joins through an ongoing lifespan too', () => {
    const out = compileRules(
      input({
        events: [
          { id: 'ev', kind: 'duration' },
          { id: 'life', kind: 'duration' },
        ],
        entities: [{ id: 'p', lifespanEventId: 'life', isOngoing: true }],
        participations: [
          { id: 'pt', entityId: 'p', eventId: 'ev', roleKey: 'exists', impliedRulesEnabled: true },
        ],
      }),
    );
    expect(ids(out)).toEqual([['ev', 'life']]);
  });

  it('assigns every edge to exactly one group, and chains of rules to one group', () => {
    const out = compileRules(
      input({
        rules: [
          { id: 'r1', rule: before('e1', 'e2') },
          { id: 'r2', rule: before('e2', 'm1') },
          { id: 'r3', rule: endpointDate(ref('m1', 'start')) },
        ],
      }),
    );
    expect(out.groups).toHaveLength(1);
    expect(out.groups[0]?.id).toBe('e1');
    expect(out.groups[0]?.edges).toEqual(out.edges);
  });
});

/** Random compiler inputs over a small pool of ids, in the shapes the app produces. */
const arbInput = fc
  .record({
    kinds: fc.array(fc.constantFrom('momentary', 'duration'), { minLength: 1, maxLength: 5 }),
    entities: fc.array(fc.boolean(), { maxLength: 3 }),
    participations: fc.array(
      fc.record({
        entity: fc.nat(2),
        event: fc.nat(7),
        role: fc.constantFrom(...ROLES.keys(), 'custom'),
        enabled: fc.boolean(),
      }),
      { maxLength: 6 },
    ),
    rules: fc.array(
      fc.record({
        pick: fc.nat(7),
        a: fc.nat(7),
        b: fc.nat(7),
        strict: fc.boolean(),
        years: fc.nat(120),
      }),
      { maxLength: 8 },
    ),
  })
  .map((spec): CompileInput => {
    const name = (index: number) =>
      `e${String(index % (spec.kinds.length + spec.entities.length))}`;
    const rule = ({ pick, a, b, strict, years }: (typeof spec.rules)[number]): TimingRule => {
      const [x, y] = [name(a), name(b)];
      const rules = [
        before(x, y),
        endpointOrder(ref(x, 'start'), ref(y, 'end'), strict),
        equality(ref(x, 'end'), ref(y, 'start')),
        containment(x, y),
        gap(x, y, days('1', '4')),
        duration(x, days(null, '9')),
        endpointDate(ref(x, 'end')),
        ageAtEvent(x, y, years, 'hijri'),
      ];
      return rules[pick % rules.length] ?? before(x, y);
    };
    return {
      events: [
        ...spec.kinds.map((kind, index) => ({ id: `e${String(index)}`, kind })),
        ...spec.entities.map((_ongoing, index) => ({
          id: `e${String(spec.kinds.length + index)}`,
          kind: 'duration' as const,
        })),
      ],
      entities: spec.entities.map((isOngoing, index) => ({
        id: `p${String(index)}`,
        lifespanEventId: `e${String(spec.kinds.length + index)}`,
        isOngoing,
      })),
      roles: ROLES,
      participations: spec.participations.map((p, index) => ({
        id: `pt${String(index)}`,
        entityId: `p${String(p.entity % 3)}`,
        eventId: name(p.event),
        roleKey: p.role,
        impliedRulesEnabled: p.enabled,
      })),
      rules: spec.rules.map((r, index) => ({ id: `r${String(index)}`, rule: rule(r) })),
    };
  });

describe('output for any input', () => {
  it('gives every compiled rule its own id, and cites only compiled rules and known points', () => {
    fc.assert(
      fc.property(arbInput, (data) => {
        const out = compileRules(data);
        const ruleIds = out.rules.map((rule) => rule.id);
        expect(new Set(ruleIds).size).toBe(ruleIds.length);
        const pointIds = new Set([ORIGIN, ...out.points.map((point) => point.id)]);
        for (const edge of out.edges) {
          expect(ruleIds).toContain(edge.ruleId);
          expect(pointIds.has(edge.from) && pointIds.has(edge.to)).toBe(true);
        }
      }),
    );
  });

  it('puts every event in exactly one group, and every edge in at most one', () => {
    fc.assert(
      fc.property(arbInput, (data) => {
        const out = compileRules(data);
        const members = out.groups.flatMap((group) => group.eventIds);
        expect([...members].sort()).toEqual(data.events.map((event) => event.id).sort());
        const grouped = out.groups.flatMap((group) => group.edges);
        for (const edge of out.edges) {
          expect(grouped).toContain(edge);
        }
        expect(out.groups.reduce((total, group) => total + group.edges.length, 0)).toBe(
          out.edges.length,
        );
        for (const group of out.groups) {
          expect(group.id).toBe([...group.eventIds].sort()[0]);
        }
      }),
    );
  });

  it('does not depend on the order of the input', () => {
    fc.assert(
      fc.property(arbInput, fc.nat(10), (data, turn) => {
        const rotate = <T>(list: readonly T[]): T[] => {
          const by = list.length === 0 ? 0 : turn % list.length;
          return [...list.slice(by), ...list.slice(0, by)].reverse();
        };
        const shuffled: CompileInput = {
          ...data,
          events: rotate(data.events),
          entities: rotate(data.entities),
          participations: rotate(data.participations),
          rules: rotate(data.rules),
        };
        expect(compileRules(shuffled)).toEqual(compileRules(data));
      }),
    );
  });
});
