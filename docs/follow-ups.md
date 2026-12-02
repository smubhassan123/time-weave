# Follow-ups

Open follow-ups only, grouped by the milestone that should do them. Delete an entry in the PR that does the work. Format and rules: `.claude/skills/build-feature-milestone/SKILL.md` ("Follow-ups file").

## M8

- **FU-1** (from M9, PR #TBD) `src/shared/calendar` exports `AxisWindow`, structurally the ADR 0003 bound object. The model's bound schema should infer to (or be checked against) that type instead of declaring a second one; the calendar can't import model. → M8, or the next model change if M8 has merged

## M10

- **FU-2** (from M9, PR #TBD) Hijri plug-in: add `'hijri'` to `CALENDAR_IDS` and one registry entry in `calendars.ts`. `normalizeDate` returns `invalid` (not `pending`) for an impossible date; keep that for Hijri. The §14.1 "Calendar oracle" Hijri-epoch rows are M10's. → M10

## M11

- **FU-3** (from M9, PR #TBD) Add `minElapsed(N)` / `maxElapsed(N)` to `CalendarPlugin`; M9 left no stub. → M11
