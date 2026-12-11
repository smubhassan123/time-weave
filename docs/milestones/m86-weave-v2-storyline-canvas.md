# M86 — Weave v2: the storyline canvas on web and phone

[← M85](m85-weave-v2-page-and-landing.md) · [All milestones](README.md) · [M87 →](m87-weave-v2-periods.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (strings) | 5 | M84, M85 |

**Summary:** The weave v2 page draws the storyline from [M84](m84-weave-v2-storyline-layout.md)'s layout: one vertical, scrollable canvas that looks the same on the web and on a phone. Threads meet at gilt knots, every title is printed in full, dates are written, and nothing floats over the drawing. The current weave links to it, and it links back.

**Design:** [`docs/design/weave-v2`](../design/weave-v2/README.md), section "The storyline canvas (1b)", with `img/storyline-web.png` and `img/storyline-phone.png`. `directions.html` section 1b shows it scrolling, for one life or three.

**Scope**
- **Component.** `src/client/components/weave-v2/storyline-canvas.tsx` (`'use client'`), rendered by the v2 page in place of the list when `view` is not `list`. It draws SVG from `storyline.ts`; no layout rules in the component.
- **Rows.**
  - A row is a button for its whole width: on the web the canvas width, minus the period label area when bands are shown. It holds:
    - The date column (web): right-aligned, small sans (the range mark under a window was removed in M90).
    - The title (Newsreader 16px on the web, 14px on a phone, bold for a key event and for the selected one).
    - The passage count in gilt ("3 passages") when the event has passages.
    - On a phone, the date line under the title ("2 AH · 624", "between 589–591").
  - Titles are never cut, hidden or clipped (`ellipsis.test.ts` applies; the canvas-label allowlist entry does not cover v2).
  - **Key events.** No data marks an event as key, so the page passes no `keyEventIds` and nothing is key: only the selected row's title is bold, and dots are paper (dashed for a window). The canvas still draws a key event (bold title, filled dot, paper knot centre) from the layout's `key` flag, so a future author flag only has to be passed in (FU-238).
  - The passage count is the passages placed at the event (revealed or said during it, not "about" links). A band that is on (`bands=`) puts M56's passage marker before the count on the rows that have a passage of that band.
  - Gap labels ("20 years") are italic, in the title column.
- **Threads, dots, knots.**
  - Threads are 3px, in their life's pigment, with smooth curves into and out of knots.
  - Frayed ends are dashed.
  - Dots are 4.5px: filled for a key event, paper for others, dashed outline for a window.
  - Knots are solid gilt with a 2px paper ring, 8px radius on the web and 7px on a phone, with a paper centre for a key event.
  - Each life's initial sits at the top of its thread.
- **Periods.**
  - On the web, the bands alternate washes, with the name, the years and the count at the right edge, plus a "See this period ›" link (to `?period=`; the period view itself is M87).
  - Under 760px, a 14px strip at the left with the name written down it; the strip is the link.
- **Selected row.** The row of `open=` (or of `cursor=event:` on load) has the second wash behind it and a 2px rubric line above; its knot gets a rubric ring. Clicking a row sets `open=` in the address with `replaceState`; the pane and tray that show it are M88.
- **Scrolling.**
  - The canvas scrolls vertically inside the page below the toolbar (web and phone), and opens scrolled to `cursor=event:` or `open=`.
  - Draw only the rows near the view when there are more than about 300 rows. Reuse `virtual.ts` if it fits; otherwise make it fit, don't add a second one.
- **Toolbar** (from M85) now drives the canvas:
  - Weave / List switches `view=list`, and the list shows every event the storyline draws (the current weave's list still leaves out crowded ones).
  - The View menu, on the web as well as on a phone, holds Shared moments only (`shared=1`), the Revelation and Hadith bands (`bands=`, drawn as M56's markers on the rows) and Display settings; on a phone it also holds Weave / List and the way back. The list has no Shared moments only link of its own any more.
  - The canvas's state (the open row, Shared moments only, the bands) is in the view, and the address follows it with `replaceState`.
  - Removing a life chip re-reads the weave.
  - Share copies the v2 address without `release=` (like reader v2, it follows the latest release).
- **Not in v2.** Zoom, the reading line and its cross-section panel, Lanes / Merged, brackets, hatching, the crowd pill, the hidden-labels note and "Spread them out". Their v1 components stay for v1.
- **Links between the weaves.**
  - v1's toolbar gets "Try the new weave" (at the right on the web and in the View menu on a phone; not in the author's preview, which v2 cannot read), and v1's `/weaves` page gets the same link, to the v2 landing. This is the only change to v1's behaviour.
  - v2's toolbar gets "Back to the current weave", at the right on the web and in the View menu on a phone.
  - Both keep the lives, `open`, `as` and `cursor`, and the choices that mean the same on both (`shared`, `bands`, `view`, `dates`, `ages`); v2 → v1 adds `release`. A v2 period with no lives opens v1 with the period's busiest people. One pure helper writes both (`weaveV2Href`, `weaveV1Href`, `src/shared/model/weave-links.ts`).
- **Keyboard and screen readers.**
  - Rows are buttons in time order with the title and the date as their name.
  - Up and down arrows move between rows when one has focus.
  - The SVG drawing is `aria-hidden`; the rows carry the meaning.
- Strings in `strings.weavesV2`.

**Out of scope:** the period header, "Might fall in this period" and moving between periods (M87); the event pane, the tray and their arrows (M88); replacing v1.

**Unit tests:**
- The canvas renders a row button per layout row with full titles, dates and passage counts, and the date line on a phone.
- Knots and dots render from the layout, with the knot radius the same for two and for three lives.
- Gap labels render.
- Period labels render on the web, and the strip renders under 760px.
- Clicking a row sets `open=` and marks it selected.
- `cursor=event:` scrolls to its row.
- `shared=1` shows knots only.
- Only rows near the view are drawn for a long weave.
- The v1 ↔ v2 links keep lives, `open`, `as` and `cursor`.
- No zoom control, reading line or crowd pill renders.
- The arrow keys move focus between rows.

**Acceptance criteria**
- [ ] The storyline for Muhammed ﷺ, Abū Bakr and ʿUmar on release-1-like data matches `img/storyline-web.png` on a 1280px window and `img/storyline-phone.png` on a 375px phone.
- [ ] Every title is readable in full for one life and for six lives.
- [ ] The current weave links to v2 and back, to the same lives and event.
- [ ] v1 looks and behaves as before, apart from the one link.
