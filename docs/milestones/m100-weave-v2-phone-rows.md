# M100 — Weave v2 on phones: rows make room for their titles

[← M99](m99-reading-insights.md) · [All milestones](README.md) · [M101 →](m101-weave-v2-phone-toolbar.md)

| Module | Plan phase | Depends on |
|---|---|---|
| client (pure layout), public UI | 5 | M84, M86, M90 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 1. On a 375px phone the weave's rows overlap: a title that wraps to two lines runs into the next row, and its date is printed over the next title (`img/phone-weave-pair.png`). After this milestone every row has room for its whole title and date, however many lines they take, and nothing overlaps at any phone width.

**Scope**
- **Today.** `placeRows` (`src/client/components/weave-v2/storyline.ts`) puts row centres a fixed `unit` apart (phone `unit: 40`, `SIZES.phone`), plus a step per year between events (`STEP_PER_YEAR`, capped at 6 years; labelled gaps at least `LABELLED_MIN_STEP` units). Rows are absolutely placed (`.row`, `--row` height, `storyline-canvas.module.css`). On phones the title (serif 14px, line-height 1.25) and the date (sans 12px) stack (`@media (max-width: 719px)`). One line of title plus the date fits in 40px; two lines (about 52px with the date) do not, so same-year rows overlap. Events with wide windows (many "between 570–630 CE" rows) make this common.
- **Rows sized by their text.** The layout takes each row's height (title lines + date) and steps by at least that height plus a small gap (start at 8px), on top of the year-based step. Keep `placeRows` pure: add an input such as `rowHeights: readonly number[]` (or a `heightOf(row)` callback); when it is missing, behave as today, so the web and tests are unchanged.
- **Measuring.** The canvas measures the rendered rows once their fonts have loaded (one `ResizeObserver` on the rows' text, or measure with an offscreen element at the title column's width), then lays out again with the heights. Re-measure when the width, the display settings (names, honorifics) or the lives change. No visible jump on first paint: until measured, assume two lines on phones (a conservative height), so the first layout never overlaps; then tighten.
- **Gap labels and knots.** Gap labels ("5 years") stay halfway between rows and must not touch the titles; knots and threads follow the new row centres (they already read `ys`).
- **Web.** Web titles sit on one line beside the date; apply the same rule there only if a measured web row is taller than its step (long titles in a narrow window).
- Note for the app: the heights-in, positions-out shape is what a Skia canvas in the Expo app will use with its own text measuring; keep it free of DOM types.

**Out of scope:** shortening titles or truncating them (the no-ellipsis rule from M69 stands); changing the year-based steps; the toolbar (M101).

**Unit tests**
- `placeRows` with heights: two same-year rows of heights 52 and 33 are at least 52/2 + 33/2 + gap apart; with no heights, positions equal today's.
- A labelled gap between two tall rows keeps its label clear of both rows.
- The canvas lays out with a two-line assumption before measuring (no row closer than the assumed height).

**Acceptance criteria**
- [ ] On a 375px phone, the Muhammad ﷺ + Abū Bakr weave and the Muhammad ﷺ-only weave show no text over other text, from top to bottom.
- [ ] The same at 320px and 414px wide, and with Names set to Both in Display settings.
- [ ] The web weave looks as before.
