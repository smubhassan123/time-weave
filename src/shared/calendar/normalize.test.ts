import { describe, expect, it } from 'vitest';

import { exactInstant, validateWindow } from './axis';
import { getCalendar } from './calendars';
import { CalendarError } from './errors';
import { labelWindow } from './labels';
import { endedOn, labelNormalizedDate, normalizeDate } from './normalize';
import type { DateInput, NormalizedDate } from './normalize';

const julianDay = getCalendar('julian');
const gregorian = getCalendar('gregorian');

function known(
  calendar: string,
  year: number,
  month?: number,
  day?: number,
  extra: { approximate?: boolean; toleranceYears?: number } = {},
): DateInput {
  return {
    kind: 'date',
    date: {
      calendar,
      year,
      ...(month === undefined ? {} : { month }),
      ...(day === undefined ? {} : { day }),
    },
    text: 'the original wording',
    ...extra,
  };
}

function hasBounds(result: NormalizedDate): boolean {
  return result.kind === 'window';
}

describe('normalizeDate: known dates', () => {
  it('turns a known day into [start of day, start of next day)', () => {
    expect(normalizeDate(known('julian', 1250, 3, 5))).toEqual({
      kind: 'window',
      window: julianDay.toAxis({ precision: 'day', year: 1250, month: 3, day: 5 }),
      basis: 'known',
      policyVersions: ['julian-v1'],
    });
  });

  it('turns a known month into its month span', () => {
    const result = normalizeDate(known('gregorian', 2000, 2));
    expect(result).toMatchObject({
      kind: 'window',
      window: gregorian.toAxis({ precision: 'month', year: 2000, month: 2 }),
    });
  });

  it('turns a year-only date into the whole year, never 1 January', () => {
    const result = normalizeDate(known('gregorian', 1250));
    expect(result).toMatchObject({
      kind: 'window',
      window: gregorian.toAxis({ precision: 'year', year: 1250 }),
    });
    const window = result.kind === 'window' ? result.window : null;
    expect(window?.upperInclusive).toBe(false);
    expect(window?.upper).not.toBe(
      gregorian.toAxis({ precision: 'day', year: 1250, month: 1, day: 1 }).upper,
    );
  });

  it('rejects impossible dates instead of saving them', () => {
    expect(normalizeDate(known('gregorian', 1900, 2, 29))).toMatchObject({ kind: 'invalid' });
    expect(normalizeDate(known('julian', 1250, 13))).toMatchObject({ kind: 'invalid' });
    expect(normalizeDate(known('julian', 10_000))).toMatchObject({ kind: 'invalid' });
    expect(normalizeDate(known('julian', 1250, undefined, 5))).toEqual({
      kind: 'invalid',
      reason: 'A day needs a month',
    });
  });
});

describe('normalizeDate: explicit windows', () => {
  it('runs from the start of the first date to the end of the last, both days included', () => {
    const result = normalizeDate({
      kind: 'between',
      from: { calendar: 'julian', year: 1250, month: 3, day: 1 },
      to: { calendar: 'julian', year: 1250, month: 3, day: 5 },
      text: 'between 1 and 5 March 1250',
    });
    expect(result).toEqual({
      kind: 'window',
      window: {
        lower: julianDay.toAxis({ precision: 'day', year: 1250, month: 3, day: 1 }).lower,
        lowerInclusive: true,
        upper: julianDay.toAxis({ precision: 'day', year: 1250, month: 3, day: 5 }).upper,
        upperInclusive: false,
      },
      basis: 'between',
      policyVersions: ['julian-v1'],
    });
  });

  it('records both calendars when the ends differ, and refuses a backwards window', () => {
    const mixed = normalizeDate({
      kind: 'between',
      from: { calendar: 'julian', year: 1500 },
      to: { calendar: 'gregorian', year: 1600 },
      text: 'between 1500 and 1600',
    });
    expect(mixed).toMatchObject({ kind: 'window', policyVersions: ['julian-v1', 'gregorian-v1'] });

    expect(
      normalizeDate({
        kind: 'between',
        from: { calendar: 'julian', year: 1600 },
        to: { calendar: 'julian', year: 1500 },
        text: 'backwards',
      }),
    ).toEqual({ kind: 'invalid', reason: 'The window ends before it starts' });
  });

  it('keeps the text when one end uses an unsupported calendar', () => {
    expect(
      normalizeDate({
        kind: 'between',
        from: { calendar: 'julian', year: 1250 },
        to: { calendar: 'coptic', year: 970 },
        text: 'between 1250 and 970 AM',
      }),
    ).toEqual({ kind: 'pending', text: 'between 1250 and 970 AM' });
  });
});

describe('normalizeDate: approximate, unsupported, and unknown input', () => {
  it('gives approximate wording a label and no bounds', () => {
    const result = normalizeDate(
      known('gregorian', 1250, undefined, undefined, { approximate: true }),
    );
    expect(result).toEqual({ kind: 'approximate', label: 'Around 1250 CE' });
    expect(hasBounds(result)).toBe(false);
    expect(result).not.toHaveProperty('window');
  });

  it('keeps approximate at month and day precision approximate', () => {
    expect(normalizeDate(known('julian', 1250, 3, undefined, { approximate: true }))).toEqual({
      kind: 'approximate',
      label: 'Around March 1250 CE',
    });
    expect(normalizeDate(known('julian', -43, 3, 15, { approximate: true }))).toEqual({
      kind: 'approximate',
      label: 'Around 15 March 44 BCE',
    });
  });

  it('turns an explicit tolerance into [start of Y-t, start of Y+t+1) and says so', () => {
    const result = normalizeDate(
      known('gregorian', 1250, undefined, undefined, { approximate: true, toleranceYears: 5 }),
    );
    expect(result).toEqual({
      kind: 'window',
      window: {
        lower: gregorian.toAxis({ precision: 'year', year: 1245 }).lower,
        lowerInclusive: true,
        upper: gregorian.toAxis({ precision: 'year', year: 1255 }).upper,
        upperInclusive: false,
      },
      basis: 'tolerance',
      policyVersions: ['gregorian-v1'],
      label: 'Around 1250 CE (± 5 years)',
    });
    expect(gregorian.toAxis({ precision: 'year', year: 1255 }).upper).toBe(
      gregorian.toAxis({ precision: 'year', year: 1256 }).lower,
    );
  });

  it('accepts a tolerance of 0 or 1 and refuses a bad one', () => {
    expect(
      normalizeDate(known('julian', 1250, undefined, undefined, { toleranceYears: 0 })),
    ).toMatchObject({
      kind: 'window',
      window: julianDay.toAxis({ precision: 'year', year: 1250 }),
    });
    expect(
      normalizeDate(known('julian', 1250, undefined, undefined, { toleranceYears: 1 })),
    ).toMatchObject({
      label: 'Around 1250 CE (± 1 year)',
    });
    for (const toleranceYears of [-1, 1.5, Number.NaN]) {
      expect(
        normalizeDate(known('julian', 1250, undefined, undefined, { toleranceYears })),
      ).toMatchObject({
        kind: 'invalid',
      });
    }
    expect(
      normalizeDate(known('julian', 9998, undefined, undefined, { toleranceYears: 5 })),
    ).toMatchObject({
      kind: 'invalid',
    });
  });

  it('keeps a tolerance at month or day precision as pending text, not bounds', () => {
    expect(normalizeDate(known('julian', 1250, 3, undefined, { toleranceYears: 2 }))).toEqual({
      kind: 'pending',
      text: 'the original wording',
    });
  });

  it('saves an unsupported calendar as pending text, verbatim', () => {
    const text = '  in the fifth year of the reign of  Hārūn ';
    expect(normalizeDate({ kind: 'date', date: { calendar: 'regnal', year: 5 }, text })).toEqual({
      kind: 'pending',
      text,
    });
    expect(
      normalizeDate({
        kind: 'date',
        date: { calendar: 'persian', year: 3 },
        approximate: true,
        text,
      }),
    ).toEqual({ kind: 'pending', text });
  });

  it('gives an unknown date no bound', () => {
    expect(normalizeDate({ kind: 'unknown' })).toEqual({ kind: 'unknown' });
  });

  it('never turns approximate, pending, or unknown input into bounds', () => {
    const results = [
      normalizeDate(known('julian', 1250, undefined, undefined, { approximate: true })),
      normalizeDate(known('julian', 1250, 3, 5, { approximate: true })),
      normalizeDate(known('regnal', 5)),
      normalizeDate({ kind: 'unknown' }),
    ];
    for (const result of results) {
      expect(hasBounds(result)).toBe(false);
    }
  });
});

describe('exact instants and "ended on"', () => {
  it('makes an instant a singleton that reads as a date', () => {
    const t = julianDay.toAxis({ precision: 'day', year: 1250, month: 3, day: 5 }).lower ?? '0';
    expect(labelWindow(exactInstant(t), 'day')).toBe('5 March 1250 CE');
  });

  it('converts "ended on D" to (start of D, start of D+1], at every precision', () => {
    const day = { precision: 'day', year: 1250, month: 3, day: 5 } as const;
    const dayWindow = julianDay.toAxis(day);
    expect(endedOn('julian', day)).toEqual({
      lower: dayWindow.lower,
      lowerInclusive: false,
      upper: dayWindow.upper,
      upperInclusive: true,
    });

    const month = { precision: 'month', year: 2000, month: 2 } as const;
    expect(endedOn('gregorian', month)).toEqual({
      lower: gregorian.toAxis(month).lower,
      lowerInclusive: false,
      upper: gregorian.toAxis(month).upper,
      upperInclusive: true,
    });

    const year = { precision: 'year', year: 1250 } as const;
    expect(endedOn('julian', year).upper).toBe(
      julianDay.toAxis({ precision: 'year', year: 1251 }).lower,
    );
  });

  it('is a valid window and never midnight at the start of the day', () => {
    const day = { precision: 'day', year: 1250, month: 3, day: 5 } as const;
    const window = endedOn('julian', day);
    expect(validateWindow(window)).toEqual({ ok: true });
    expect(window.lowerInclusive).toBe(false);
    expect(window.upperInclusive).toBe(true);
    expect(window.upper).toBe(
      julianDay.toAxis({ precision: 'day', year: 1250, month: 3, day: 6 }).lower,
    );
  });

  it('reads as the day, month, or year it ended in', () => {
    expect(
      labelWindow(endedOn('julian', { precision: 'day', year: 1250, month: 3, day: 5 }), 'day'),
    ).toBe('In 5 March 1250 CE');
    expect(
      labelWindow(endedOn('julian', { precision: 'day', year: 1250, month: 3, day: 5 }), 'month'),
    ).toBe('In March 1250 CE');
    expect(
      labelWindow(endedOn('gregorian', { precision: 'month', year: 1700, month: 2 }), 'month'),
    ).toBe('In February 1700 CE');
    expect(labelWindow(endedOn('gregorian', { precision: 'year', year: 1700 }), 'year')).toBe(
      'In 1700 CE',
    );
  });
});

describe('labelNormalizedDate', () => {
  it('words every kind of result', () => {
    expect(labelNormalizedDate(normalizeDate(known('julian', 1250, 3)), 'month')).toBe(
      'In March 1250 CE',
    );
    expect(
      labelNormalizedDate(
        normalizeDate(known('julian', 1250, undefined, undefined, { toleranceYears: 5 })),
        'year',
      ),
    ).toBe('Around 1250 CE (± 5 years)');
    expect(
      labelNormalizedDate(
        normalizeDate(known('julian', 1250, undefined, undefined, { approximate: true })),
        'year',
      ),
    ).toBe('Around 1250 CE');
    expect(labelNormalizedDate(normalizeDate(known('regnal', 5)), 'year')).toBe(
      'Date interpretation pending',
    );
    expect(labelNormalizedDate({ kind: 'unknown' }, 'year')).toBe('Date unknown');
  });

  it('refuses to label an invalid date', () => {
    expect(() => labelNormalizedDate(normalizeDate(known('julian', 1250, 13)), 'year')).toThrow(
      CalendarError,
    );
  });
});
