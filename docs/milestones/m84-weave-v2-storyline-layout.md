# M84 — Weave v2: the storyline layout

[← M83](m83-discard-changes.md) · [All milestones](README.md) · [M85 →](m85-weave-v2-page-and-landing.md)

| Module | Plan phase | Depends on |
|---|---|---|
| client (pure layout, no UI) | 5 | M38, M47, M65 |

**Summary:** The pure layout that weave v2 draws: where each row, thread, dot, knot, gap label and period band of the vertical storyline goes, for the web and for a phone. No page and no drawing yet. [M86](m86-weave-v2-storyline-canvas.md) draws it. The current weave's layout (`layout.ts`, `scale.ts`, `columns.ts`, `crowd.ts`) stays as it is for v1.

**Design:** [`docs/design/weave-v2`](../design/weave-v2/README.md), section "The storyline canvas (1b)". Open `directions.html`, section 1b, to see the layout at work; its `orderPos`, `story` and `storyVraw` functions are a working sketch of the rules below, not code to copy.

**Scope**
- **Where it lives.** A new `src/client/components/weave-v2/storyline.ts` (plus small files beside it if one gets long). It is pure: plain data in, plain data out, no React. It takes the weave the server already returns (`Weave`, `getPinnedWeave`: lives, events, participations, periods) and a `{ phone, width, sharedOnly, period? }` option.
- **Rows.**
  - One row per drawn event, in time order. Use the order the current list view uses (`list-rows.ts` / `layoutWeave`'s marks), so the two views never disagree. Undated events are left out of the canvas as in v1 (the list still shows them).
  - Row positions: the step between two rows is `1 + 0.3 × min(gapYears, 6)` units, where `gapYears` is the distance between the two events' positions in the order. A unit is 46px on the web and 40px on a phone.
  - A gap of 2 years or more gets a gap label ("20 years", rounded) halfway between the rows (more than 6 years until M90).
  - The layout never turns an order position into a date: dates shown are the event's own `DateWords` (hard rule 5).
- **Threads.**
  - One column per drawn life: 36px apart on the web; on a phone 28, 20, 12 or 10px by the number of lives (a flat 20px until M90).
  - Each thread runs from its lifespan's start row to its end row. Clamp it to the first and last rows; an end outside the drawn rows frays.
  - Frayed (dashed) ends follow M65's rule. A life with no dated lifespan runs from its first event to its last (`eventsExtent`, `LaneLayout.fromEvents`).
  - Order the columns to keep crossings few: busiest life first, then a simple greedy swap that reduces crossings at knots. Keep it deterministic.
- **Dots and knots.**
  - An event with one drawn life is a dot on that life's column, marked `key` or not and `window` or not.
  - An event shared by two or more drawn lives is a knot: its column is the first of those lives' columns in order.
  - Each sharing thread gets a path that leaves its own column about 13px (11px on a phone) before the knot, meets the knot's column at the row, and returns 13px after. Return the path as points; the canvas draws them as smooth curves.
  - A knot's size never depends on how many lives are in it.
- **Date column (web).** For each row: the date words to show. (A range-mark length for a date window, `min(56, 5 × windowYears)` px, was dropped in M90.)
- **Period bands.**
  - For each period event in the weave: its first and last row, its name, its years and its event count.
  - Bands are laid out in row space, so a period with no rows has no band.
  - The narrow form (a strip at the left edge) is used when `phone` is set or `width < 760`.
- **Selected row.** Given the open event id, return its row so the canvas can draw the wash and the rubric line, and so `cursor=event:` can scroll to it.
- **Period mode** (used by [M87](m87-weave-v2-periods.md), built here so the layout is one function).
  - With `period` set, rows are only the events dated for certain inside the period's extent.
  - Events whose window only overlaps it come back separately as `maybe` rows, which have dots but no threads.
  - Threads that began before the period fray in at the top.
- **Shared only.** With `sharedOnly`, rows are only the knots, as `shared=1` does today.
- **Size.** The layout returns the total height and the rows' y positions, so the canvas can draw only the rows in view (see M86).

**Out of scope:** drawing, the page, the pane, the address, any change to v1's layout files.

**Unit tests:**
- Row spacing: a 1-year gap gives one unit plus 0.3, and gaps of 6 and 20 years give the same step; a gap label appears exactly when the gap is 2 years or more (over 6 until M90).
- The same weave gives the same layout twice (deterministic).
- Column order puts the busiest life first and reduces crossings on a three-life case with alternating pairs.
- Every shared event becomes one knot, whose position does not depend on how many lives are in it; each sharing thread passes through it.
- A dot is marked `window` for a sometime-between date and `key` for a key event.
- Frayed ends for an uncertain lifespan and for a life with no dated lifespan.
- Period bands cover exactly their rows; the narrow form below 760px.
- Period mode: certain events inside, overlapping windows in `maybe`, events outside left out, threads frayed in at the top.
- `sharedOnly` keeps only knots.
- Undated events are not rows.
- No row has a date made up from its order.

**Acceptance criteria**
- [ ] `storyline.ts` lays out release-1-like data (fixtures) for one and three lives, web and phone, with every rule above covered by a test.
- [ ] v1's layout files are unchanged.
