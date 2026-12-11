# M90 — Weave v2 polish: gap labels, dates without underline, and columns on phones

[← M89](m89-weave-v2-pane-and-avatars.md) · [All milestones](README.md) · [M91 →](m91-search-sheet-fixed-size.md)

| Module | Plan phase | Depends on |
|---|---|---|
| client (pure layout), public UI | 5 | M84, M86 |

**Summary:** Feedback on `/weaves/v2` (Mubashir, 2026-12-11, items 5, 6 and 8). Every gap that adds space between two rows says how many years it is, in a quieter grey sans-serif style. The dates of the rows lose the line under them. On phones the threads sit closer together, and get thinner, as more lives are added, so 2–3 lives look roomy and 5–10 still fit.

**Scope**
- **A label on every gap of 2 years or more (item 5, agreed 2026-12-11).**
  - Today `placeRows` (`weave-v2/storyline.ts`) widens the step for up to 6 years between rows but labels only gaps of more than 6 (`LABELLED_GAP_YEARS`). So a 5-year gap (Ḥilf al-Fuḍūl 589 → marriage to Khadījah 594) is empty space with no words, which reads as inconsistent.
  - New rule: a gap is labelled when it is 2 years or more (rounded years, same measure as now: from the earlier row's start to the next row's start). Gaps under 2 years add their small step and no label. The step lengths and the 6-year cap stay as they are.
  - The label keeps its words ("5 years") and its place halfway between the rows, in the title column.
  - New style for `.gap` (`storyline-canvas.module.css`): the sans-serif UI font, small (12px), upright (not italic), with tabular numerals, in `--faded-ink` grey so it does not draw the eye. Same on phones.
- **No underline under dates (item 6).** Remove the range line drawn under each row's date (`.range`, `rangeMark`). Drop `rangeMark` from the layout and its tests if nothing else reads it. The dashed knots for windows stay; that is how a window still shows.
- **Thread spacing on phones by the number of lives (item 8).**
  - Today phones use a fixed column `pitch` of 20px (`SIZES.phone`). Make the phone pitch and the thread width depend on how many columns are drawn, by thresholds, for example:
    - 1–3 lives: pitch 28px, thread 3px (roomy).
    - 4–6 lives: pitch 20px, thread 2.5px.
    - 7–10 lives: pitch 14px, thread 2px; the knot and dot radii shrink a step only if they would touch.
    - 11–20 lives (the most a weave holds, `MAX_SELECTED_ENTITIES`): pitch 10px, thread 1.5px; the canvas may scroll sideways as it does now.
  - Pick the exact numbers by checking a 375px phone with 2, 3, 5, 8, 10 and 20 lives; record the table in the PR and in a named constant with a comment. The title column keeps at least what it has today with 5 lives.
  - The web keeps its current pitch and width unless a threshold clearly helps there too; say in the PR.
  - Knots stay a constant size within one weave (locked rule from the weave v2 design).

**Out of scope:** Hijri date switch on the weave (item 7, dropped by the person 2026-12-11; the site's Display settings already choose AH/CE); changing how gaps are measured.

**Unit tests:**
- `placeRows`: gaps of 1.5, 2, 5 and 20 years: no label, label, label, label; step lengths unchanged.
- Rows render no range line.
- Phone layout pitch and thread width for 2, 5 and 10 lives follow the thresholds; web unchanged.
- The CSS scan tests (`weaves-v2-css.test.ts`) still pass with the new `.gap` style.

**Acceptance criteria**
- [ ] Every visible stretch of empty space between rows on the Muhammad ﷺ + Abū Bakr weave carries a grey "N years" label in the new style.
- [ ] Row dates have no line under them.
- [ ] On a 375px phone, a 2-life weave looks roomy and a 10-life weave fits without the title column getting cramped.
