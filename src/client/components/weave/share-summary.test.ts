import { describe, expect, it } from 'vitest';

import { weaveSummary } from './share-summary';
import { day } from './testing/builders';

const A = '00000000-0000-4000-8000-00000000000a';

const summary = (
  names: string[],
  search: string,
  openedAt = 50,
  dates: 'ah-ce' | 'ce-ah' | 'ah' | 'ce' = 'ah-ce',
) => weaveSummary({ names, search, openedAt, dates, eventTitles: { [A]: 'Uḥud' } });

describe('what a link to the weave shows', () => {
  it('names the lives in view, as a list', () => {
    expect(summary(['Khadījah'], '')[0]).toBe('Khadījah');
    expect(summary(['Khadījah', 'ʿAlī'], '')[0]).toBe('Khadījah and ʿAlī');
    expect(summary(['Khadījah', 'the Prophet ﷺ', 'ʿAlī', 'Abu Bakr'], '')[0]).toBe(
      'Khadījah, the Prophet ﷺ, ʿAlī and Abu Bakr',
    );
    expect(summary([], '')[0]).toBe('');
  });

  it('says how much time is in view at the zoom of the address, with the choices that come along', () => {
    const [, view] = summary(['A'], `?entities=${A}&zoom=0`);
    expect(view).toMatch(/^About \d+ years in view, with your calendar and age choices$/);
    expect(view).not.toBe(summary(['A'], `?entities=${A}&zoom=100`)[1]);
  });

  it('uses the zoom the weave opened at when the address has none, or is not a weave', () => {
    const opened = summary(['A'], `?entities=${A}`, 30)[1];
    expect(summary(['A'], `?entities=${A}&zoom=30`)[1]).toBe(opened);
    expect(summary(['A'], '?zoom=30', 70)[1]).toBe(summary(['A'], '', 70)[1]);
    expect(summary(['A'], `?entities=${A}&zoom=999`, 30)[1]).toBe(opened);
  });
});

describe('the bands of passages in what a link shows', () => {
  it('names the bands that are on, and says nothing when there are none', () => {
    expect(summary(['A'], `?entities=${A}`)).toHaveLength(2);
    expect(summary(['A'], `?entities=${A}&bands=poetry`)).toHaveLength(2);
    expect(summary(['A'], `?entities=${A}&bands=hadith`)[2]).toBe(
      'With the Hadith band of passages',
    );
    expect(summary(['A'], `?entities=${A}&bands=hadith,revelation`)[2]).toBe(
      'With the Revelation and Hadith bands of passages',
    );
  });

  it('comes before the reading line', () => {
    const lines = summary(['A'], `?entities=${A}&bands=revelation&cursor=event:${A}`);
    expect(lines[2]).toBe('With the Revelation band of passages');
    expect(lines[3]).toBe('The reading line at Uḥud');
  });
});

describe('the reading line in what a link shows', () => {
  const lines = (cursor: string, dates?: 'ah-ce' | 'ce-ah' | 'ah' | 'ce') =>
    summary(['A'], `?entities=${A}&cursor=${cursor}`, 50, dates);

  it('says where the line is on a day, in the first calendar the reader’s setting shows', () => {
    // The axis day of 1 Muḥarram 1 AH, 19 July 622 Gregorian (16 July Julian).
    const at = day(0);
    expect(lines(`date:${at}`)[2]).toBe('The reading line at 1 Muḥarram 1 AH');
    expect(lines(`date:${at}`, 'ce-ah')[2]).toBe('The reading line at 16 July 622 CE');
    expect(lines(`date:${at}`, 'ce')[2]).toBe('The reading line at 16 July 622 CE');
  });

  it('says where the line is on a year, by the years it covers', () => {
    const from = day(0);
    const to = day(354);
    expect(lines(`date:${from}..${to}`)[2]).toBe('The reading line at 1 AH');
  });

  it('names the event the line is on, when the weave draws it', () => {
    expect(lines(`event:${A}`)[2]).toBe('The reading line at Uḥud');
  });

  it('has no line when the address puts the line nowhere, or on an event the weave does not know', () => {
    expect(summary(['A'], `?entities=${A}`)).toHaveLength(2);
    expect(lines('event:00000000-0000-4000-8000-0000000000ff')).toHaveLength(2);
    expect(lines('nonsense')).toHaveLength(2);
  });
});
