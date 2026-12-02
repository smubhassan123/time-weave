# Calendar module

Every date and calendar rule lives here (plan sections 5.1 to 5.7 and 5.12, [ADR 0003](../../../docs/adr/0003-coordinates-and-ranges.md)). The module imports nothing from the rest of the app, not even `src/shared/helpers`, and uses no `Date`, `Intl`, or date library. Import it only through its entry point, `@/shared/calendar`.

Gregorian (proleptic), Julian, and Hijri live here (M9, M10). Elapsed-year envelopes and ages are M11.

## The axis

An axis value is a whole number of seconds since 1970-01-01 on the proleptic Gregorian calendar, at 86,400 seconds a day (policy id `AXIS_POLICY_ID`, `civil-axis-v1`). Values leave this module as canonical decimal strings (ADR 0003), built with `BigInt`, so they never pass through a `number`. A **day number** is the same thing counted in days; day arithmetic uses safe integers with floor division and no fractions.

`AxisWindow` is the ADR 0003 bound object `{ lower, lowerInclusive, upper, upperInclusive }`. `validateWindow(window)` enforces its rules: a `null` side is never inclusive, `lower <= upper`, and equal bounds mean both inclusive.

Years are astronomical (0 is 1 BCE, -1 is 2 BCE). Supported years are **-9999 to 9999** in Gregorian and Julian, and **1 to 9999** in Hijri (`MIN_YEAR`, `MAX_YEAR`); anything outside is a validation error.

## Buckets and plug-ins

A `Bucket` is a known year, month, or day: `{ precision: 'year', year }`, `{ precision: 'month', year, month }`, or `{ precision: 'day', year, month, day }`.

`getCalendar(id)` returns the `CalendarPlugin` for `'gregorian'`, `'julian'`, or `'hijri'` (`isCalendarId(text)` checks a string). A plug-in has:

| Member             | Meaning                                                                                                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`               | The calendar id.                                                                                                                                                                                                     |
| `policyVersion`    | `gregorian-v1`, `julian-v1`, or `hijri-v1`. Bump it when the calendar's conversion rules change.                                                                                                                     |
| `validate(bucket)` | `{ ok: true }` or `{ ok: false, reason }`. Rejects non-integers, month 0 or 13, day 0, days past the month's length (29 February in a non-leap year), and years outside the supported range.                         |
| `toAxis(bucket)`   | The bucket as `[start, nextStart)`: lower inclusive, upper exclusive. A year gives the whole year, never 1 January. Hijri widens it by the day tolerance at both ends. Throws `CalendarError` for an invalid bucket. |
| `fromDay(day)`     | The calendar date (a day bucket) of an axis day number. Hijri throws `CalendarError` before 1 Muḥarram 1 AH.                                                                                                         |
| `label(bucket)`    | English label with the era always shown: "5 March 1250 CE", "March 1250 CE", "1250 CE", "44 BCE".                                                                                                                    |

The registry is one `Record<CalendarId, CalendarPlugin>` in `calendars.ts`; a new calendar is one entry there and its id in `CALENDAR_IDS`. M11 adds `minElapsed` and `maxElapsed` to the plug-in interface; there is no stub for the elapsed-year envelope until then.

Gregorian and Julian differ only in their leap rule and day-number algorithm (`day-number.ts`, after Hinnant's `days_from_civil`, adapted to the Julian rule). The tests check them against an oracle of known day numbers from outside the module.

## Hijri (policy `hijri-v1`)

`hijri.ts` holds the plug-in (plan section 5.3). It is the **arithmetic (tabular) civil** calendar: 1 Muḥarram 1 AH is Julian 16 July 622 (Gregorian 19 July 622, a Friday), years follow the 30-year cycle with leap years at 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, and 29, odd months have 30 days, even months 29, and Dhū al-Ḥijjah has 30 in a leap year (a year is 354 or 355 days). Modern Umm al-Qura tables are not used for historical dates.

- **Tolerance.** Real months began with a sighting, so a Hijri date is its arithmetic span **widened by `HIJRI_DAY_TOLERANCE` (2 days) at both ends**: `[start - 2 days, end + 2 days)`. A day is five days wide. Months and years are widened the same way, once at each end, not per day. Because `toAxis` does the widening, `normalizeDate`, `between`, `endedOn`, and year tolerances all pick it up. Change the tolerance, the epoch, or the leap pattern and you must bump `hijri-v1`.
- **No Hijri date before 1 AH.** A Hijri year is at least 1, and `fromDay` throws `CalendarError` for a day before 1 Muḥarram 1 AH. The window of 1 Muḥarram 1 AH itself reaches two days before the epoch, because of the tolerance. Events before the Hijra are encoded relative to anchor events (M11), and "before Hijra" labels are not built here.
- **Labels.** `label(bucket)` is the Hijri date in its own words, the era always shown: "12 Rabīʿ I 3 AH", "Shawwāl 3 AH", "3 AH". `hijriDualLabel(bucket)` adds the CE span of the _widened_ window, in the CE convention, so it is never narrower than the window: "3 AH (624–625 CE)" (one en dash, no spaces, for years), and for months and days "Shawwāl 3 AH (March 625 CE – April 625 CE)" (spaced en dash). A widened span is at least five days long, so its CE ends never coincide and there is no one-label form.
- **Intercalation uncertain.** Some historians argue early Hijri dates were shifted by pre-Islamic intercalation (nasīʾ). A `date` input may set `intercalationUncertain: true`, and then it is never adjusted silently:
  - without `intercalationToleranceDays` the result is `pending` and keeps the author's text;
  - with it, the window is the arithmetic span widened by that many days at both ends: `{ kind: 'window', basis: 'intercalation', toleranceDays }`. The number must be a whole number of at least `HIJRI_DAY_TOLERANCE`, because a smaller one would narrow the default;
  - with `toleranceYears` too, the result is `pending` (the two are never combined); with `approximate: true` and no `toleranceYears` it stays `approximate`, with no bounds;
  - the flag on a non-Hijri date, or a tolerance without the flag, is `invalid`.

Day numbers come from `hijriToDay` and `dayToHijri` (pure integer arithmetic, `floorDiv` from `day-number.ts`). The tests check them against a table of tabular dates worked out outside the module, plus properties (round trip, month lengths, leap years).

## Interpreting author input

`normalizeDate(input)` takes structured input (no free-text parser) and returns one of:

| Result                                                       | When                                                                                                                                                          | Bounds                                                                         |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `{ kind: 'window', window, basis: 'known', policyVersions }` | A known day, month, or year.                                                                                                                                  | The whole bucket.                                                              |
| `{ kind: 'window', basis: 'between' }`                       | `{ kind: 'between', from, to }`.                                                                                                                              | From the start of `from` to the end of `to`; both buckets are included.        |
| `{ kind: 'window', basis: 'tolerance', label }`              | A year-precision date with `toleranceYears` (whole years).                                                                                                    | `[start of Y-t, start of Y+t+1)`; the label says "Around 1250 CE (± 5 years)". |
| `{ kind: 'approximate', label }`                             | `approximate: true` with no tolerance. "Around 1250 CE".                                                                                                      | **None.**                                                                      |
| `{ kind: 'pending', text }`                                  | An unsupported calendar, a tolerance at month or day precision, or an intercalation-uncertain Hijri date with no tolerance of its own.                        | **None.** `text` is the author's wording, verbatim.                            |
| `{ kind: 'unknown' }`                                        | `{ kind: 'unknown' }`.                                                                                                                                        | **None.**                                                                      |
| `{ kind: 'invalid', reason }`                                | An impossible date (30 February, 30 Ṣafar, a Hijri year below 1), a day without a month, a bad tolerance, a misplaced intercalation flag, a backwards window. | None. Fix it; do not save it as a rule.                                        |

No path turns unknown or approximate input into hard bounds. A tolerance is the only way approximate wording constrains anything, and the result records that it did.

`exactInstant(axisValue)` gives the singleton `[t, t]`, both inclusive.

`endedOn(calendarId, bucket)` converts an inclusive "ended on D" (plan section 5.7) to `(start of D, start of D+1]`: lower exclusive, upper inclusive at the exclusive end of the bucket, at whatever precision the bucket has. It is never midnight at the start of D.

## Labels and the CE convention

CE display follows the historians' convention: Julian dates before 15 October 1582, Gregorian from then on. `CE_LEGEND` is the legend text. A CE bucket takes its calendar from its first day, so "1582 CE" runs from 1 January (Julian) to 1 January 1583 and "October 1582 CE" from 1 October (Julian) to 1 November. The axis itself stays proleptic Gregorian.

- `ceLabelOfDay(day, precision = 'day')` labels an axis day number in the CE convention. The era is always shown ("1250 CE", "2 BCE").
- `labelWindow(window, precision)` words a window at a display precision (`'day' | 'month' | 'year'`):

| Window          | Label                                                                                                             |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Exact singleton | The date at that precision: "5 March 1250 CE"                                                                     |
| One bucket      | "In March 1250 CE"                                                                                                |
| Bounded         | "Sometime between 1 March 1250 CE and 5 March 1250 CE"                                                            |
| Lower only      | "After 5 March 1250 CE" (exclusive, on a boundary: after the end of that bucket) or "On or after 6 March 1250 CE" |
| Upper only      | "Before 6 March 1250 CE" (exclusive, on a boundary) or "On or before 6 March 1250 CE"                             |
| No bounds       | "Date unknown"                                                                                                    |

An exclusive upper bound on a bucket boundary shows as the last included bucket. A bound that does not sit on a boundary at the display precision is rounded **outward**, so a label is never narrower than its window, and no label shows a midpoint. A window `(start of D, start of D+1]` (what `endedOn` makes) reads "In D".

`labelNormalizedDate(result, precision)` words any `normalizeDate` result: windows through `labelWindow` (a tolerance keeps "Around 1250 CE (± 5 years)"), approximate input as "Around 1250 CE", pending input as "Date interpretation pending", unknown input as "Date unknown". An `invalid` result has no label (it throws).

## Axis ticks

`axisTicks(startAxis, endAxis, maxTicks)` returns `{ value, label }[]` for a visible range. It tries steps from coarsest to finest (1000, 500, 250, 100, 50, 25, 10, 5, 2, 1 years; 6, 3, 1 months; 10, 5, 2, 1 days) and keeps the finest one with at most `maxTicks` ticks. Ticks sit on the first instant of a CE-convention bucket inside the range, `value` is an exact axis value, and the label is at the step's precision. Year steps count display years ("500 BCE", "1500 CE"; there is no year 0). Day steps count from the 1st of each month. It returns `[]` when even the coarsest step has too many ticks or the range holds no bucket start. Ticks are for drawing only, never a date claim.

## Decisions the docs do not make

- Integer arithmetic only; `BigInt` for axis values, safe-integer day numbers for calendar math.
- Supported years are -9999 to 9999 per calendar.
- `normalizeDate` has a fifth result, `invalid`, for impossible input; `pending` is for input that is valid but unsupported.
- An approximate date with a tolerance at month or day precision is `pending`, not a guess.
- A Hijri bucket's window is the arithmetic span plus the tolerance on each end; the Hijri label never changes. The tolerance is not narrowed by the author (a stated weekday is not modeled).
- `intercalationToleranceDays` is the author's whole tolerance, replacing the default, not added to it.
- Labels always show the era, even for years like 1250 CE.
- `labelWindow` rounds outward and reads `(start of D, start of D+1]` as "In D".
