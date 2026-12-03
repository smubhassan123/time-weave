import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { strings } from '@/shared/strings';

import { BoundsAge, BoundsDates } from './bounds-words';
import type { BoundsState } from './use-bounds';

const text = strings.author.bounds;
const dates = (bounds: BoundsState | null) => renderToStaticMarkup(<BoundsDates bounds={bounds} />);
const age = (bounds: BoundsState | null) => renderToStaticMarkup(<BoundsAge bounds={bounds} />);

describe('the bounds as words', () => {
  const available: BoundsState = {
    status: 'available',
    dates: { ah: 'Rajab 5 BH', ce: '615 CE' },
    age: { lunar: 'Age 52 to 54', solar: 'Age 50 to 52' },
  };

  it('words the dates in both calendars, as the reading page does', () => {
    expect(dates(available)).toBe(
      '<span class="date"><span class="date-ah">Rajab 5 BH</span><span class="date-ce">615 CE</span></span>',
    );
  });

  it('words the age in both year types', () => {
    expect(age(available)).toBe(
      '<span class="age-lunar">Age 52 to 54</span><span class="age-solar">Age 50 to 52</span>',
    );
  });

  it('says a missing date stays missing, and gives no age that is not there', () => {
    const none: BoundsState = { status: 'available', dates: null, age: null };
    expect(dates(none)).toBe(text.none);
    expect(age(none)).toBe('');
  });

  it('says why there is nothing to show yet, and nothing while it is on its way', () => {
    expect(dates({ status: 'draft' })).toBe(text.draft);
    expect(dates({ status: 'unavailable', reason: 'validation' })).toBe(text.validation);
    expect(dates({ status: 'unavailable', reason: 'contradiction' })).toBe(text.contradiction);
    for (const quiet of [{ status: 'loading' }, { status: 'error' }, null] as const) {
      expect(dates(quiet)).toBe('');
      expect(age(quiet)).toBe('');
    }
  });
});
