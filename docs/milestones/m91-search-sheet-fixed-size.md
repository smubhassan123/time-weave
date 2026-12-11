# M91 — Search sheets keep one size while you type

[← M90](m90-weave-v2-rows-and-phone-columns.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M69, M85 |

**Summary:** Feedback (Mubashir, 2026-12-11, item 9). The search sheets grow and shrink as the query and its results change, so the page jumps. They should keep one size, set by the screen, and scroll their results inside.

**Scope**
- Applies to every `Sheet` (M69) that holds a search box with results: weave v2's "+ Add a life" (`weave-v2-add-life.tsx`) and the reader's life switcher (`life-switcher.tsx`). Check for any other sheet or dialog with a search box and results and include it.
- Add an option to `Sheet` (for example `fixedHeight`) rather than changing every sheet: with it, the sheet's height is fixed from the viewport, not the content:
  - Web (dialog): a fixed height such as `min(640px, 100dvh - 2 * var(--space-4))`.
  - Phone (bottom sheet): the full sheet height it already uses (`100dvh - var(--space-8)`), whatever the results.
- The header and search box stay put at the top; only the results list scrolls (`overflow-y: auto`, `min-height: 0`), with `scrollbar-gutter: stable` so the width does not change when a scrollbar appears.
- With few or no results the sheet keeps its height (empty space below, or the existing "no lives match" line at the top of the list).
- No layout shift: typing, clearing and the results arriving never change the sheet's size or position.

**Out of scope:** the header's site search field (it is a page, not a sheet); sheets without a search box (Display settings, Share, people lists).

**Unit tests:**
- `Sheet` with `fixedHeight` sets the fixed-height class; without it, unchanged.
- Add a life and the life switcher pass `fixedHeight`.
- CSS scan: the fixed-height rule uses `height` (not only `max-height`) and the results container scrolls.

**Acceptance criteria**
- [ ] On the web and a 375px phone, opening Add a life and typing a query that goes from many results to none and back leaves the sheet exactly the same size.
- [ ] Long result lists scroll inside the sheet; the search box stays visible.
