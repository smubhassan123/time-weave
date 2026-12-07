import { describe, expect, it } from 'vitest';

import { exactInstant, getCalendar } from '@/shared/calendar';

import type { NumrangeBounds } from './bounds';
import { lifeAtAGlance } from './life-glance';

const julian = getCalendar('julian');
const hijri = getCalendar('hijri');

/** The window of one Julian day, or of a run of years. */
const day = (year: number, month: number, dayOfMonth: number): NumrangeBounds =>
  julian.toAxis({ precision: 'day', year, month, day: dayOfMonth });
const years = (from: number, to: number): NumrangeBounds => ({
  ...julian.toAxis({ precision: 'year', year: from }),
  upper: julian.toAxis({ precision: 'year', year: to }).upper,
  upperInclusive: false,
});
const UNKNOWN: NumrangeBounds = {
  lower: null,
  lowerInclusive: false,
  upper: null,
  upperInclusive: false,
};

const life = (overrides: Partial<Parameters<typeof lifeAtAGlance>[0]> = {}) =>
  lifeAtAGlance({
    born: day(570, 4, 20),
    died: day(632, 6, 8),
    isOngoing: false,
    chapters: [],
    ...overrides,
  });

describe('a life at a glance', () => {
  it('words an exact lifespan as two days, neither of them a range', () => {
    expect(life({ born: exactInstant('0'), died: exactInstant('86400') })).toEqual([
      {
        kind: 'born',
        when: { ce: '1 January 1970 CE', ah: '22 Shawwāl 1389 AH' },
        years: { ce: '1970 CE', ah: '1389 AH' },
        range: false,
        wordings: [],
        sources: [],
      },
      {
        kind: 'died',
        when: { ce: '2 January 1970 CE', ah: '23 Shawwāl 1389 AH' },
        years: { ce: '1970 CE', ah: '1389 AH' },
        range: false,
        wordings: [],
        sources: [],
      },
    ]);
    // A date known to the day is a day, even where the calendar words the day's window.
    const [born, died] = life();
    expect(born).toMatchObject({ kind: 'born', range: false });
    expect(died).toMatchObject({ kind: 'died', range: false, when: { ah: 'in 13 Rabīʿ I 11 AH' } });
  });

  it('gives the years of a date alone for the scale beside the marks, and none for an unknown one', () => {
    const [born, died] = life({ born: years(572, 574), died: UNKNOWN });
    expect(born).toMatchObject({ years: { ce: '572–574 CE' } });
    expect(died).toMatchObject({ years: null });
  });

  it('carries the author’s wordings of the birth and the death', () => {
    const [born, died] = life({
      wordings: { born: ['Rabīʿ al-Awwal, in the Year of the Elephant'], died: [] },
    });
    expect(born).toMatchObject({ wordings: ['Rabīʿ al-Awwal, in the Year of the Elephant'] });
    expect(died).toMatchObject({ wordings: [] });
  });

  it('marks an uncertain birth as a range, and words it as no narrower than the window', () => {
    const [born, died] = life({ born: years(572, 574) });
    expect(born).toMatchObject({ kind: 'born', range: true });
    expect(born?.kind === 'born' ? born.when?.ce : '').toMatch(
      /^sometime between 572 CE and 57[34] CE$/,
    );
    expect(died).toMatchObject({ kind: 'died', range: false });
  });

  it('words a birth in one year to read after the verb: "Born in 570 CE", with no capital "In"', () => {
    const [born, died] = life({ born: years(570, 570), died: years(632, 632) });
    expect(born).toMatchObject({ kind: 'born', when: { ce: 'in 570 CE', ah: null } });
    expect(died).toMatchObject({ kind: 'died', when: { ce: 'in 632 CE' } });
  });

  it('says nothing is known about a date the release does not have, and invents no bound', () => {
    const [born, died] = life({ born: UNKNOWN, died: UNKNOWN });
    expect(born).toEqual({
      kind: 'born',
      when: null,
      years: null,
      range: false,
      wordings: [],
      sources: [],
    });
    expect(died).toEqual({
      kind: 'died',
      when: null,
      years: null,
      range: false,
      wordings: [],
      sources: [],
    });
  });

  it('ends a life that goes on with "continues", whatever the end window is', () => {
    const rows = life({ isOngoing: true, died: UNKNOWN });
    expect(rows.map((row) => row.kind)).toEqual(['born', 'continues']);
    expect(life({ isOngoing: true }).at(-1)).toEqual({ kind: 'continues' });
  });

  it('puts the chapters and offices between birth and death, in the order given', () => {
    const rows = life({
      chapters: [
        { id: 'a', title: 'Merchant in Mecca', office: false, extent: years(595, 610) },
        { id: 'b', title: 'Caliph', office: true, extent: hijriYears(11, 13) },
      ],
    });
    expect(rows.map((row) => row.kind)).toEqual(['born', 'chapter', 'office', 'died']);
    expect(rows[1]).toMatchObject({
      id: 'a',
      title: 'Merchant in Mecca',
      when: { ce: '595–610 CE' },
    });
    expect(rows[2]).toMatchObject({ id: 'b', title: 'Caliph', when: { ah: '10–14 AH' } });
  });

  it('words a chapter with an open side in full rather than as years', () => {
    const open: NumrangeBounds = { ...day(610, 1, 1), upper: null, upperInclusive: false };
    const [, chapter] = life({
      chapters: [{ id: 'a', title: 'Later', office: false, extent: open }],
    });
    expect(chapter).toMatchObject({ kind: 'chapter' });
    expect(chapter?.kind === 'chapter' ? chapter.when?.ce : '').toMatch(/^On or after/);
  });
});

function hijriYears(from: number, to: number): NumrangeBounds {
  return {
    ...hijri.toAxis({ precision: 'year', year: from }),
    upper: hijri.toAxis({ precision: 'year', year: to }).upper,
    upperInclusive: false,
  };
}
