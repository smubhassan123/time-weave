import { describe, expect, it } from 'vitest';

import type { PeriodOption } from './weaves-v2-period';
import { SUGGESTED_PERIODS, suggestedPeriods } from './weaves-v2-side';

const years = { ce: '610–622 CE', ah: null };
const option = (id: string, extra: Partial<PeriodOption> = {}): PeriodOption => ({
  id,
  name: id,
  years,
  parent: null,
  events: 1,
  ...extra,
});
const ids = (periods: readonly PeriodOption[]) => periods.map((period) => period.id);

describe('suggestedPeriods', () => {
  it('leaves out a nested period and a period open on a side, and keeps the rest in the order given', () => {
    const periods = [
      option('before', { events: 2 }),
      option('meccan', { events: 1 }),
      // Counts the most, but it lies inside the Meccan period.
      option('year-of-grief', { parent: 'meccan', events: 90 }),
      // Open on a side: no years, and it counts everything on that side.
      option('caliphate', { years: null, events: 115 }),
      option('medinan', { events: 3 }),
    ];
    expect(SUGGESTED_PERIODS).toBe(4);
    expect(ids(suggestedPeriods(periods))).toEqual(['before', 'meccan', 'medinan']);
  });

  it('suggests at most four, the earliest in time order', () => {
    const periods = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => option(id));
    expect(ids(suggestedPeriods(periods))).toEqual(['a', 'b', 'c', 'd']);
  });
});
