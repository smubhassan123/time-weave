import { describe, expect, it } from 'vitest';

import type { EntityRecord } from '@/server/repo/public-content';
import type { PublicExplanation, PublicResolvedEvent } from '@/server/repo/public-timing';
import type { NumrangeBounds } from '@/shared/model';

import { inOrder, namesOf, summaryOf, timingOf } from './views';

const range = (lower: string | null, upper: string | null): NumrangeBounds => ({
  lower,
  lowerInclusive: lower !== null,
  upper,
  upperInclusive: upper !== null,
});

const event = (extent: NumrangeBounds): PublicResolvedEvent => ({
  componentResultId: 'c',
  eventId: 'e',
  start: extent,
  end: extent,
  startKind: 'exact',
  endKind: 'exact',
  possibleExtent: extent,
});

const step = (ruleId: string) => ({
  from: 'origin',
  to: 'e:start',
  ruleId,
  value: '100',
  strict: false,
});
const explanation = (
  id: string,
  endpoint: 'start' | 'end',
  side: 'lower' | 'upper',
  rules: string[],
): PublicExplanation => ({
  id,
  eventId: 'e',
  endpoint,
  side,
  chain: { steps: rules.map(step), ruleIds: rules },
});

describe('the timing of an event', () => {
  it('takes its status from the possible extent, never from a date to show', () => {
    expect(timingOf(event(range('100', '100')), []).status).toBe('exact');
    expect(timingOf(event(range('100', null)), []).status).toBe('lower_only');
    expect(timingOf(event(range(null, null)), []).status).toBe('unbounded');
    expect(Object.keys(timingOf(event(range('1', '2')), [])).sort()).toEqual([
      'basis',
      'end',
      'explanationId',
      'start',
      'status',
    ]);
  });

  it('is of the source basis only when every bound is one rule of the author’s own', () => {
    const own = [
      explanation('a', 'start', 'lower', ['rule-1']),
      explanation('b', 'start', 'upper', ['rule-1']),
    ];
    expect(timingOf(event(range('1', '1')), own).basis).toBe('source');
    const chained = [...own, explanation('c', 'end', 'lower', ['rule-1', 'rule-2'])];
    expect(timingOf(event(range('1', '1')), chained).basis).toBe('inferred');
    const builtIn = [explanation('d', 'start', 'lower', ['builtin:life:x'])];
    expect(timingOf(event(range('1', '1')), builtIn).basis).toBe('inferred');
  });

  it('is inferred when nothing dated it, and has no explanation to show', () => {
    expect(timingOf(event(range(null, null)), [])).toMatchObject({
      basis: 'inferred',
      explanationId: null,
    });
  });

  it('is inferred when a derivation is too large to be stored inline', () => {
    const stored = { ...explanation('a', 'start', 'lower', ['rule-1']), chain: null };
    expect(timingOf(event(range('1', '1')), [stored]).basis).toBe('inferred');
  });

  it('points at the first explanation in a fixed order: start before end, lower before upper', () => {
    const shuffled = [
      explanation('end-upper', 'end', 'upper', ['r']),
      explanation('start-upper', 'start', 'upper', ['r']),
      explanation('end-lower', 'end', 'lower', ['r']),
      explanation('start-lower', 'start', 'lower', ['r']),
    ];
    expect(inOrder(shuffled).map((item) => item.id)).toEqual([
      'start-lower',
      'start-upper',
      'end-lower',
      'end-upper',
    ]);
    expect(timingOf(event(range('1', '1')), shuffled).explanationId).toBe('start-lower');
  });
});

describe('an event as a list shows it', () => {
  it('has its title, kind, class, and timing and nothing else of the row', () => {
    const timing = timingOf(event(range('1', '1')), []);
    expect(
      summaryOf(
        { event_id: 'e', revision: 3, title: 'T', kind: 'momentary', display_class: 'period' },
        timing,
      ),
    ).toEqual({ id: 'e', title: 'T', kind: 'momentary', displayClass: 'period', timing });
  });
});

describe('namesOf', () => {
  const life = (avatarKey: string | null): EntityRecord => ({
    id: 'e',
    slug: 'e',
    entity_type: 'person',
    lifespan_event_id: 'l',
    version: {
      revision: 1,
      display_name: 'Umar',
      names: { version: 1, english: 'Umar' },
      aliases: [],
      summary: null,
      about: null,
      about_schema_version: null,
      about_refs: null,
      is_ongoing: false,
      honorific_key: 'companion',
      avatar_key: avatarKey,
    },
  });

  it('carries the type, honorific key and avatar key that pick the avatar', () => {
    expect(namesOf(life('star-caliph'))).toMatchObject({
      entityType: 'person',
      honorificKey: 'companion',
      avatarKey: 'star-caliph',
    });
    expect(namesOf(life(null)).avatarKey).toBeNull();
  });
});
