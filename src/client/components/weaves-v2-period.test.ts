import { describe, expect, it } from 'vitest';

import { rangeWords } from './weaves-v2-period';

describe('rangeWords', () => {
  const first = { ah: '1 AH', ce: '622 CE' };
  const last = { ah: '10 AH', ce: '632 CE' };

  it('titles years with both sides in each calendar: "1 AH – 10 AH"', () => {
    expect(rangeWords(first, last)).toEqual({ ah: '1 AH – 10 AH', ce: '622 CE – 632 CE' });
  });

  it('titles only until as "Up to …" and only since as "From …"', () => {
    expect(rangeWords(null, { ah: null, ce: '610 CE' })).toEqual({ ah: null, ce: 'Up to 610 CE' });
    expect(rangeWords({ ah: '11 AH', ce: '632 CE' }, null)).toEqual({
      ah: 'From 11 AH',
      ce: 'From 632 CE',
    });
  });

  it('leaves the Hijri words out when either side has none, so the CE words stand alone', () => {
    expect(rangeWords({ ah: null, ce: '44 BCE' }, last)).toEqual({
      ah: null,
      ce: '44 BCE – 632 CE',
    });
    expect(rangeWords(first, { ah: null, ce: '700 CE' })).toEqual({
      ah: null,
      ce: '622 CE – 700 CE',
    });
  });
});
