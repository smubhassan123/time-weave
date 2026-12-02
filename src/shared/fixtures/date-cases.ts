import {
  dayOf1970,
  GREGORIAN_1_BCE_JAN_1,
  GREGORIAN_1582_10_15,
  GREGORIAN_2000_02_29,
  GREGORIAN_AROUND_1250,
  GREGORIAN_BETWEEN_1250,
  GREGORIAN_YEAR_1250,
  HIJRI_12_RABI_I_1,
  HIJRI_EPOCH_DAY,
  HIJRI_SHAWWAL_3,
  HIJRI_YEAR_3,
  instantAt,
  JULIAN_1582_10_04,
  JULIAN_1900_02_29,
  JULIAN_44_BCE_MAR_15,
} from './dates';
import type { DateSpec } from './dates';
import type { DateCase } from './types';

function dateCase(
  id: string,
  title: string,
  plan: string,
  spec: DateSpec,
  extra: Partial<Pick<DateCase, 'toleranceYears' | 'label'>> = {},
): DateCase {
  return {
    id,
    title,
    plan,
    originalText: spec.text,
    original: spec.original,
    window: spec.window,
    ...extra,
  };
}

/**
 * Every accepted way to enter a date, with the window it must normalize to (plan 5.4). The
 * windows are hand-derived (see `dates.ts`). One case per precision and calendar, and the
 * calendar oracle dates of plan 14.1.
 */
export const dateCases: DateCase[] = [
  dateCase('date-instant', 'An exact instant is a singleton', '5.4', instantAt(10)),
  dateCase('date-day', 'A known day is the whole day, never a midnight', '5.4', dayOf1970(1)),
  dateCase(
    'date-year-only',
    'A year alone is the whole year, with no exact 1 January',
    '5.4',
    GREGORIAN_YEAR_1250,
  ),
  dateCase(
    'date-month-hijri',
    'A Hijri month is its arithmetic span widened by 2 days at each end',
    '5.3',
    HIJRI_SHAWWAL_3,
    {
      label: {
        source: 'Shawwāl 3 AH',
        dual: 'Shawwāl 3 AH (March 625 CE – April 625 CE)',
      },
    },
  ),
  dateCase(
    'date-between',
    'Between two dates runs from the start of the first to the end of the last',
    '5.4',
    GREGORIAN_BETWEEN_1250,
  ),
  dateCase(
    'date-around-with-tolerance',
    'Approximate wording constrains only through an explicit tolerance',
    '5.12',
    GREGORIAN_AROUND_1250,
    { toleranceYears: 5 },
  ),
  dateCase(
    'date-hijri-day',
    '12 Rabīʿ al-Awwal is the arithmetic day widened by 2 days, five days wide',
    '5.3',
    HIJRI_12_RABI_I_1,
    {
      label: {
        source: '12 Rabīʿ I 1 AH',
        dual: '12 Rabīʿ I 1 AH (22 September 622 CE – 26 September 622 CE)',
      },
    },
  ),
  dateCase(
    'date-hijri-year',
    '3 AH spans parts of two CE years and is labeled so',
    '5.3',
    HIJRI_YEAR_3,
    { label: { source: '3 AH', dual: '3 AH (624–625 CE)' } },
  ),
  dateCase(
    'date-oracle-hijri-epoch',
    '1 Muḥarram 1 AH, widened, reaches before the epoch',
    '5.3',
    HIJRI_EPOCH_DAY,
  ),
  dateCase(
    'date-oracle-1582-julian-last-day',
    '4 October 1582 (Julian) is the day before the Gregorian 15 October',
    '5.2',
    JULIAN_1582_10_04,
  ),
  dateCase(
    'date-oracle-1582-gregorian-first-day',
    '15 October 1582 (Gregorian) starts where 4 October (Julian) ends',
    '5.2',
    GREGORIAN_1582_10_15,
  ),
  dateCase('date-oracle-1-bce', 'Astronomical year 0 is 1 BCE', '5.5', GREGORIAN_1_BCE_JAN_1),
  dateCase(
    'date-oracle-44-bce',
    '15 March 44 BCE, the Julian year -43',
    '5.5',
    JULIAN_44_BCE_MAR_15,
  ),
  dateCase(
    'date-oracle-gregorian-leap-day',
    '29 February 2000 exists: 2000 is a Gregorian leap year',
    '5.2',
    GREGORIAN_2000_02_29,
  ),
  dateCase(
    'date-oracle-julian-leap-day',
    '29 February 1900 exists in the Julian calendar',
    '5.2',
    JULIAN_1900_02_29,
  ),
];
