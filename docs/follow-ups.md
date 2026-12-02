# Open follow-ups

Open items only, grouped by the milestone that should do them. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M8

- **FU-4** (from M9, PR #14) `src/shared/calendar` exports `AxisWindow`, structurally the ADR 0003 bound object. The model's bound schema should infer to (or be checked against) that type instead of declaring a second one; the calendar can't import model. → M8, or the next model change if M8 has merged

## M10

- **FU-5** (from M9, PR #14) Hijri plug-in: add `'hijri'` to `CALENDAR_IDS` and one registry entry in `calendars.ts`. `normalizeDate` returns `invalid` (not `pending`) for an impossible date; keep that for Hijri. The §14.1 "Calendar oracle" Hijri-epoch rows are M10's. → M10

## M11

- **FU-6** (from M9, PR #14) Add `minElapsed(N)` / `maxElapsed(N)` to `CalendarPlugin`; M9 left no stub. → M11

## M35

- **FU-1** (from M34) Reading progress joins the one `tw_reader` cookie (`src/shared/model/reader-cookie.ts`, codec in `src/client/reader/reader-cookie.ts`). Bump `READER_COOKIE_VERSION` only if old settings may be dropped; otherwise add `progress` as an optional field so saved display settings survive. → M35

## M36

- **FU-2** (from M34) The reading screen's "Aa" button (W2) and the weave's view options (M5) reuse `DisplaySettingsButton`; don't build a second panel. → M36, M38

## Any

- **FU-3** (from M34) The shell links to `/lives`, `/weaves`, `/how-dates-work`, `/search` and `/sources-and-method` (`src/client/components/public-routes.ts`), which 404 until their milestones add the pages. Change a path only in that file. → M36, M43, M48
