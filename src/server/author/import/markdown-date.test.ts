import { describe, expect, it } from 'vitest';

import { dateOfText } from './markdown-date';

describe('a date typed as text', () => {
  it.each([
    ['2 AH Ramadan 17', { calendar: 'hijri', year: 2, month: 9, day: 17 }],
    ['2 AH ramadan', { calendar: 'hijri', year: 2, month: 9 }],
    ['3 AH Shawwāl 7', { calendar: 'hijri', year: 3, month: 10, day: 7 }],
    ['3 AH rabi I 12', { calendar: 'hijri', year: 3, month: 3, day: 12 }],
    ['3 AH Dhu al-Qadah', { calendar: 'hijri', year: 3, month: 11 }],
    ['3 AH 10', { calendar: 'hijri', year: 3, month: 10 }],
    ['3 AH 10 7', { calendar: 'hijri', year: 3, month: 10, day: 7 }],
    ['624 CE', { calendar: 'gregorian', year: 624 }],
    ['624 CE March 17', { calendar: 'gregorian', year: 624, month: 3, day: 17 }],
    ['c. 570 CE', { calendar: 'gregorian', year: 570, approximate: true }],
    ['44 BCE', { calendar: 'gregorian', year: 44, era: 'bce' }],
    ['  1 ah  ', { calendar: 'hijri', year: 1 }],
  ])('reads %s', (written, date) => {
    expect(dateOfText(written)).toEqual({ ok: true, date });
  });

  it('refuses a month the calendar does not have', () => {
    expect(dateOfText('2 AH March 3')).toMatchObject({
      ok: false,
      message: expect.stringContaining('“March”') as string,
    });
    expect(dateOfText('2 AH 13')).toMatchObject({ ok: false });
  });

  it('refuses text that is not a year and an era', () => {
    for (const written of ['624', 'Ramadan 2 AH', 'spring', '']) {
      expect(dateOfText(written)).toMatchObject({ ok: false });
    }
  });
});
