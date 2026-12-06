# Calendar module

Every date and calendar rule lives here (plan sections 5.1 to 5.7 and 5.12, [ADR 0003](../../../docs/adr/0003-coordinates-and-ranges.md)). The module imports nothing from the rest of the app, not even `src/shared/helpers`, and uses no `Date`, `Intl`, or date library. Import it only through its entry point, `@/shared/calendar`.

Gregorian (proleptic), Julian, and Hijri live here (M9, M10), with elapsed-year envelopes and ages (M11).

## The axis

An axis value is a whole number of seconds since 1970-01-01 on the proleptic Gregorian calendar, at 86,400 seconds a day (policy id `AXIS_POLICY_ID`, `civil-axis-v1`). Values leave this module as canonical decimal strings (ADR 0003), built with `BigInt`, so they never pass through a `number`. A **day number** is the same thing counted in days; day arithmetic uses safe integers with floor division and no fractions.

`AxisWindow` is the ADR 0003 bound object `{ lower, lowerInclusive, upper, upperInclusive }`. `validateWindow(window)` enforces its rules: a `null` side is never inclusive, `lower <= upper`, and equal bounds mean both inclusive.

Years are astronomical (0 is 1 BCE, -1 is 2 BCE). Supported years are **-9999 to 9999** in Gregorian and Julian, and **1 to 9999** in Hijri (`MIN_YEAR`, `MAX_YEAR`); anything outside is a validation error.

## Buckets and plug-ins

A `Bucket` is a known year, month, or day: `{ precision: 'year', year }`, `{ precision: 'month', year, month }`, or `{ precision: 'day', year, month, day }`.

`getCalendar(id)` returns the `CalendarPlugin` for `'gregorian'`, `'julian'`, or `'hijri'` (`isCalendarId(text)` checks a string). A plug-in has:

| Member                           | Meaning                                                                                                                                                                                                              |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                             | The calendar id.                                                                                                                                                                                                     |
| `policyVersion`                  | `gregorian-v1`, `julian-v1`, or `hijri-v1`. Bump it when the calendar's conversion rules change.                                                                                                                     |
| `validate(bucket)`               | `{ ok: true }` or `{ ok: false, reason }`. Rejects non-integers, month 0 or 13, day 0, days past the month's length (29 February in a non-leap year), and years outside the supported range.                         |
| `toAxis(bucket)`                 | The bucket as `[start, nextStart)`: lower inclusive, upper exclusive. A year gives the whole year, never 1 January. Hijri widens it by the day tolerance at both ends. Throws `CalendarError` for an invalid bucket. |
| `fromDay(day)`                   | The calendar date (a day bucket) of an axis day number. Hijri throws `CalendarError` before 1 Muḥarram 1 AH.                                                                                                         |
| `label(bucket)`                  | English label with the era always shown: "5 March 1250 CE", "March 1250 CE", "1250 CE", "44 BCE".                                                                                                                    |
| `yearKind`                       | `'solar'` (Gregorian, Julian) or `'lunar'` (Hijri), for words such as "63 lunar years".                                                                                                                              |
| `minElapsed(n)`, `maxElapsed(n)` | The fewest and most whole days from any day to its n-th anniversary (see "Elapsed years and ages" below). `maxElapsedYears` is the largest `n` accepted.                                                             |

The registry is one `Record<CalendarId, CalendarPlugin>` in `calendars.ts`; a new calendar is one entry there and its id in `CALENDAR_IDS`.

`monthNames(calendar)` is the twelve month names the labels use, in order (the Hijri names, or the English ones for Gregorian and Julian), so a typed month name can be read with the same words the labels write.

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

## Elapsed years and ages (plan section 5.9)

Ages and year counts ("died at 63 lunar years") relate two points that may both be uncertain, and a year is not a fixed number of days. The calendar gives each rule the narrowest constant bounds that are guaranteed to contain the truth, never narrower, and a few days wider at most.

**Day envelope: `minElapsed(n)` and `maxElapsed(n)`.** Over every start day `d` of the calendar, the shortest and longest count of days from `d` to the day on which `n` years have elapsed (its n-th anniversary: same month and day, `n` years on). `n` is a whole number from 0 to `maxElapsedYears` (19,998 solar, 9,998 Hijri); anything else throws `CalendarError`. Both are whole days (safe integers).

- **Closed form, no search over dates.** An anniversary keeps the month and day, so the days it spans are the days from the start of year `a` to the start of year `a + n` for some `a`: `toDay(a + n, 1, 1) - toDay(a, 1, 1)`, a run of `n` consecutive years. A start on 29 February whose anniversary year has no 29 February, or 30 Dhū al-Ḥijjah in a common Hijri year, has two readings, the last day of the month or the day after it; each reading is again the span of some run of `n` consecutive years (the first loses the leap day the run gains at its start, the second keeps it). So `minElapsed(n)` and `maxElapsed(n)` are the minimum and maximum of that difference over the `a` of one leap cycle (400 years Gregorian, 4 Julian, 30 Hijri): at most 400 steps, with nothing cached. Both bounds are reached by some start day, which the tests check against every start day of a cycle.
- **Solar:** 365 or 366 days a year, from the leap rule. `minElapsed(0) = maxElapsed(0) = 0`. Four Julian years are always 1461 days; four Gregorian years are 1460 or 1461. For 63 Gregorian years the envelope is 23,009 to 23,011 days (63 x 365 = 22,995, plus 14 to 16 leap days; 14 when a skipped century year falls inside).
- **Hijri:** 354 or 355 days a year, from the 30-year cycle, **widened for sighting**: each of the two dates may be off by `HIJRI_DAY_TOLERANCE`, so the span is `2 x HIJRI_DAY_TOLERANCE` (4) days shorter or longer: `minElapsed = max(0, arithmetic min - 4)`, `maxElapsed = arithmetic max + 4`. For 63 lunar years the arithmetic span is 22,325 to 22,326 days (63 x 354 = 22,302, plus 23 or 24 leap days), and the envelope is **22,321 to 22,330 days**. `maxElapsed(0)` is 4, not 0.

**Axis envelope: `yearCountEnvelope(calendarId, form, years)`.** The bound on `later - earlier` in axis seconds, as an exclusive `AxisWindow` of canonical decimal strings. The engine's points are instants anywhere inside their days, so the days are converted outward.

| Form  | Reading                                                             | Days `D` between the two days                 | Rule (plan 5.9)                                        |
| ----- | ------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------ |
| `age` | "aged N at E", "N full years after" (N = 0 allowed)                 | `minElapsed(N) <= D <= maxElapsed(N + 1) - 1` | `minElapsed(N) <= E.start - birth < maxElapsed(N + 1)` |
| `era` | "in the Nth year counting from A", "in the Nth year after" (N >= 1) | `minElapsed(N - 1) <= D <= maxElapsed(N) - 1` | `minElapsed(N - 1) <= X - A < maxElapsed(N)`           |

The day count is whole: the later day is on or after the n-th anniversary of the earlier and before the next, so `D < maxElapsed(n + 1)`, which is `D <= maxElapsed(n + 1) - 1`. Instants inside days `e` and `b` differ by more than `(e - b - 1)` days and less than `(e - b + 1)` days. With `D` in `[Dmin, Dmax]` the seconds lie in the open window `((Dmin - 1) x 86,400, (Dmax + 1) x 86,400)`, and both ends are exclusive. The envelope is therefore a day wider than the day range at each end, and `D` itself is within a few days of the truth.

The two forms are one span shifted by a year: the Nth year of an era is age `N - 1`, so for the same N the era envelope is the age envelope of `N - 1`, and the two always differ. Gregorian, N = 3: age is days 1095 to 1460 (seconds from `1094 x 86,400` to `1461 x 86,400`, exclusive), era is days 730 to 1095 (seconds from `729 x 86,400` to `1096 x 86,400`). Gregorian 63 as an age: days 23,009 to 23,375, seconds from `23,008` to `23,376` days. Hijri 63 as an age: days 22,321 to 22,683, seconds from `22,320` to `22,684` days. Age 0 starts a day before 0: two instants on the same day can be in either order, so the later point may come first.

**The 14.1 lunar-age row.** "Died at 63 lunar years" with a birth window `[L, U)`: the death window is `(L + envelope.lower, U + envelope.upper)`, both exclusive. The tests check, for every birth day in the window, that every exact death instant (both anniversary readings) is inside it, and that it is wider than their span by at most a few days: 4 at each end for solar, 7 for Hijri.

**"About N years" is a label.** `aboutYearsLabel(calendarId, years)` gives "About 63 lunar years" (Hijri is lunar, Gregorian and Julian solar). It has no bounds; an author who wants one chooses an age or an era form, or a tolerance.

**Back to years: `elapsedToYears(calendarId, window)`.** Takes an elapsed-time bound in axis seconds, either side may be `null`, and returns `{ minYears, maxYears, label }`, rounded **outward**. A bound allows the day differences from `floor(lower / 86,400)` to `ceil(upper / 86,400)`, whatever the inclusivity. An age `n` is possible when `[minElapsed(n), maxElapsed(n + 1) - 1]` meets that range, so `minYears` is the smallest such `n` and `maxYears` the largest, which gives 0 for an unbounded or negative lower side and `null` for an unbounded upper side. The label reads "63 lunar years" when equal, "between 23 and 26 solar years", "at least 23 solar years", or "an unknown number of solar years" with no limit. Reading the envelope of 63 back gives "between 62 and 64" years: 23,009 days is also the longest 62 years (23,010 days at the most), so the outward reading cannot say 63. It throws `CalendarError` for an invalid window, one wholly before 0 days, or one beyond `maxElapsedYears`.

**An instant has a time of day.** A date at `instant` precision carries `secondOfDay` (a whole number from 0 to 86,399; the model requires it, and forbids it at every other precision). `exactInstantOnDay(calendarId, dayBucket, secondOfDay)` gives the singleton `[t, t]` of that second of that day. Hijri has no instant: its day is widened by the sighting tolerance, so the model rejects the combination and `exactInstantOnDay` throws.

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
- `labelYears(window, 'ce' | 'hijri')` is the short form for a card: "570 CE", "605–615 CE" (every year the window touches, so never narrower), or "11 AH". A window with an open side, or a Hijri label of a day before 1 AH, gives `null`: a missing date stays missing.
- `labelDates(window)` and `labelDateYears(window)` give an event's dates in both calendars (`{ ah, ce }`), for a page that shows both and lets the reader choose. `labelDates` words the window at its day, month or year, by how wide it is (`labelWindow` in CE, `labelHijriWindow` in AH); `labelDateYears` is the short form of `labelYears` in both. A window with no bound at all is `null`, and `ah` is `null` where there is no Hijri label (a window that touches a day before 1 AH, or crosses it), so a page shows the CE words alone.
- `isOneDay(window)` is true for a window within one calendar day (a date known to the day) and false for a range or an open side, so a page can mark a range apart from a day.
- `ageYears(window, 'lunar' | 'solar')` reads an age bound as completed years in lunar (Hijri) or solar (Gregorian) years, or `null` where the calendar has no reading of it.
- `labelHijriWindow(window, precision)` is `labelWindow` in Hijri words ("Rabīʿ I 1 AH", "Rabīʿ I 1 AH – Jumādā II 3 AH"), with the same outward rounding. It is `null` where the window starts before 1 AH, which has no Hijri date; an invalid window still throws.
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

`hijriTicks(startAxis, endAxis, maxTicks)` is the same for the Hijri calendar: steps of 1000 down to 1 year, then 6, 3, and 1 months, labels like "Rabīʿ I 1 AH", on the first instant of the arithmetic (tabular) month, not widened by the sighting tolerance. There are no ticks before 1 AH. The weave draws both sets and CSS on `data-dates` shows the reader's.

## Decisions the docs do not make

- Integer arithmetic only; `BigInt` for axis values, safe-integer day numbers for calendar math.
- Supported years are -9999 to 9999 per calendar.
- `normalizeDate` has a fifth result, `invalid`, for impossible input; `pending` is for input that is valid but unsupported.
- An approximate date with a tolerance at month or day precision is `pending`, not a guess.
- A Hijri bucket's window is the arithmetic span plus the tolerance on each end; the Hijri label never changes. The tolerance is not narrowed by the author (a stated weekday is not modeled).
- `intercalationToleranceDays` is the author's whole tolerance, replacing the default, not added to it.
- Labels always show the era, even for years like 1250 CE.
- `labelWindow` rounds outward and reads `(start of D, start of D+1]` as "In D".
- Elapsed envelopes are in whole days (`minElapsed`, `maxElapsed`) from the leap cycle of each calendar, and the Hijri one adds `2 x HIJRI_DAY_TOLERANCE` at each end. The years of a start on 29 February (or 30 Dhū al-Ḥijjah) with no anniversary are read both ways. Hijri `maxElapsed(0)` is 4 days.
- The axis envelope is `((Dmin - 1) x 86,400, (Dmax + 1) x 86,400)`, both ends exclusive, because both points are instants inside their days. The era form is the age form of `N - 1`.
- `elapsedToYears` ignores the inclusivity of a bound (it only widens the result), and rejects a window wholly before 0 days rather than guess an age.
- A date at `instant` precision has a `secondOfDay`; Hijri has no instant precision.
- `NORMALIZER_VERSION` is one version for the whole module, recorded on releases and component results. Bump it with any of the policy versions above; a test lists them so a change cannot pass unnoticed.
- A Hijri tick sits on the arithmetic first day of its bucket, because a tick is a place to draw, not a date claim, so the tolerance of a date does not move it.
