import 'server-only';

import { monthNames } from '@/shared/calendar';
import type { CalendarId } from '@/shared/calendar';
import { fillTemplate, normalizeSearchText } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import type { ImportDate } from './records';

const text = strings.author.workspace.import.errors.markdown;

export type DateText =
  | { readonly ok: true; readonly date: ImportDate }
  | { readonly ok: false; readonly message: string };

/** `c.` (about), a year, its era, and the rest: a month and a day, each optional. */
const DATE_TEXT = /^(c\.\s*)?(\d+)\s+(AH|CE|BCE)\b\s*(.*)$/iu;

const ERAS: Record<string, { readonly calendar: CalendarId; readonly bce: boolean }> = {
  ah: { calendar: 'hijri', bce: false },
  ce: { calendar: 'gregorian', bce: false },
  bce: { calendar: 'gregorian', bce: true },
};

const bad = (written: string): DateText => ({
  ok: false,
  message: fillTemplate(text.badDate, { text: written }),
});

/** The month a word or a number names in the calendar, matched like names are: accents and case do not matter. */
function monthOf(calendar: CalendarId, written: string): number | null {
  if (/^\d+$/u.test(written)) {
    const number = Number(written);
    return number >= 1 && number <= 12 ? number : null;
  }
  const wanted = normalizeSearchText(written);
  const at = monthNames(calendar).findIndex((name) => normalizeSearchText(name) === wanted);
  return at < 0 ? null : at + 1;
}

/**
 * A date as it is typed in a markdown file (M58): `c.` for "about", then the year and its era
 * (`AH` is Hijri; `CE` and `BCE` are Gregorian), then a month, as a number or as the calendar
 * names it, then a day. `2 AH Ramadan 17`, `624 CE`, `c. 570 CE`, `3 AH 10`. It is read into the
 * parts a JSON file gives (`importDateSchema`), which the calendar module then checks and bounds,
 * so a date that is not real is refused there. A range is written with the parts, not as text.
 */
export function dateOfText(written: string): DateText {
  const found = DATE_TEXT.exec(written.trim());
  const [, about, year, eraWord, rest = ''] = found ?? [];
  const era = eraWord === undefined ? undefined : ERAS[eraWord.toLowerCase()];
  if (year === undefined || era === undefined) {
    return bad(written);
  }
  const words = rest
    .trim()
    .split(/\s+/u)
    .filter((word) => word !== '');
  // A day is the last word when a month comes before it.
  const last = words.at(-1);
  const day = words.length >= 2 && last !== undefined && /^\d+$/u.test(last) ? Number(last) : null;
  const monthWords = (day === null ? words : words.slice(0, -1)).join(' ');
  let month: number | null = null;
  if (monthWords !== '') {
    month = monthOf(era.calendar, monthWords);
    if (month === null) {
      return {
        ok: false,
        message: fillTemplate(text.badMonth, { month: monthWords, calendar: era.calendar }),
      };
    }
  }
  return {
    ok: true,
    date: {
      calendar: era.calendar,
      year: Number(year),
      ...(month === null ? {} : { month }),
      ...(day === null ? {} : { day }),
      ...(era.bce ? { era: 'bce' as const } : {}),
      ...(about === undefined ? {} : { approximate: true }),
    },
  };
}
