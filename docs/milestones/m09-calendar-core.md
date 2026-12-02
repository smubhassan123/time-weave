# M9 — Calendar module: core, Gregorian, and Julian

[← M8](m08-domain-schemas.md) · [All milestones](README.md) · [M10 →](m10-calendar-hijri.md)

| Module | Plan phase | Depends on |
|---|---|---|
| calendar | 0 | M2 |

**Summary:** The reusable calendar module: Gregorian, Julian, BCE, precision windows, and every date label.

**Goal:** the reusable date module that owns every calendar rule (§5.1–§5.7).

**Scope**
- `src/shared/calendar` with one public entry point and a README describing its API.
- The calendar plug-in interface from §5.2: validate at day, month, or year precision; convert a bucket to an axis interval with inclusivity; convert axis values to labels; elapsed-year envelope (filled in M11); policy version.
- Gregorian (proleptic) and Julian plug-ins built on day-number algorithms; astronomical years; BCE/CE labels.
- CE display convention: Julian before 15 October 1582, Gregorian after, with a legend string (§5.2).
- Precision table from §5.4, approximate wording (§5.12), and unsupported input saved as pending text (§5.6).
- Inclusive "ended on" converts to the exclusive end of the bucket (§5.7).
- Label helpers: "In …", "Sometime between …", "Before/After …", and axis tick labels for any zoom level.

**Unit tests:** an oracle table of known day numbers from an independent source (Calendrical Calculations) covering BCE, year 0, leap years, and the 1582 switch; invalid dates rejected; year-only input gives the whole-year window; label output for each precision.

**Acceptance criteria**
- [ ] The module imports nothing from outside itself; its API is documented.
- [ ] No path turns unknown or approximate input into hard bounds.
