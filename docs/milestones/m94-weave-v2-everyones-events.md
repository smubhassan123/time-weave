# M94 — Weave v2: everyone's events in a period or range of years

[← M93](m93-weave-v2-date-range.md) · [All milestones](README.md) · [M95 →](m95-tidy-periods.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M93 |

**Summary:** From a period or a range of years, a reader can list every event of those years, whoever took part, not only the events of the lives on the weave. For example, "all events of the Meccan period". The list is in time order: events dated for certain inside come first, then "Might fall in this period" (or "in these years"). Each row opens the event in the pane.

**Design:** no new mockup. It is the weave v2 list view (`view=list`, M85/M86) with the period or range header of M87/M93 above it.

**Scope**
- **Address.** `?everyone=1` with `period=` or `since` / `until`. It always shows the list, so `view` is not read.
  - `everyone=1` with neither is dropped with the notice "Everyone's events need a period or years, so the weave is shown." It is never a 404.
  - `entities=` is kept in the address, so "Back to the weave" can return to the same lives, but it does not narrow the list.
- **Read: one cached timeline per release.**
  - Add `getReleaseTimeline(release)` in `src/server/public/`, cached per release with `cachePerRelease` (like `getReleaseWeavePeriods`). It holds every placed event of display class `event`: id, title, possible extent, and the ids of its people.
  - Switch `getWeavePeriods` and M93's `busiestIn` to read from this timeline, so the release's resolved events are read once, not once per reader.
  - The list filters the timeline in memory against the period's or range's extent: certain by `extentWithin`, `maybe` by `extentsOverlap`. That is the same rule as M87 and M93, so the counts agree.
  - Event summaries, dates in words and participant names for the rows on screen come from the existing summary readers (`summariesOf`, `summariesOfParticipations`), read in one batch per page.
  - Add the timeline to `warmRelease` (M48/perf PR 78), so the first reader after a publish doesn't pay for it.
- **Header.** The period or range header of M87/M93 (title, years, "N events · M might fall here"), with "Everyone" in place of the lives in the toolbar.
  - **Toolbar:** the Weave/List switch is hidden. "Back to the weave" drops `everyone` and returns to the weave of the same window and lives (or the busiest people).
  - **Previous and next periods** (M87) keep `everyone=1`.
  - **Entry link:** on every period or range header of M87/M93, add "Everyone's events (K)", where K is the certain and `maybe` events of the window counted from the timeline. It sets `everyone=1`.
- **Rows.** One per event: its date in words, its title, and up to three of its people by name with "and N more".
  - The rows are buttons. They open the event in the pane (M88), read as everyone, and the arrow keys move between rows as in the list view.
  - `maybe` rows sit under the "Might fall in this period (M)" / "Might fall in these years (M)" rule with their window words ("between 621–623").
  - Show 100 rows at a time, with a "Show more" button. Reuse the reveal-more pattern of M62's All lives list, not a new one.
- **Empty.** A window with no events says "No events are dated in these years yet."
- **Phone.** The same list, full width, with the event opening in the tray (M88).
- Strings in `strings.weavesV2`. Schema change in `weavesV2QuerySchema`.

**Data and speed:** release 1 has 451 resolved events and 302 lives. `resolved_events` has GiST indexes on `possible_extent` and `start_window`, and the timeline is read once per release and filtered in memory. This needs no migration and no new index, and stays fast well past ten times today's data. If a release ever grows past a few thousand events, page the timeline read and filter in SQL with the existing GiST index (`overlaps`). Don't add that now.

**Decisions** (made while building; the scope above is otherwise as written)
- **The timeline holds the rows' words too.** `ReleaseTimeline` (`src/server/public/release-timeline.ts`) is the events (id, title, possible extent, people ids, in time order) the display names of the release's people, which `busiestIn` already needed, and their honorific keys. A row's date words come from its extent (`labelEventYears`, the storyline's own wording of a row's years), its title from the timeline, and its people's names from the names map, so the list reads nothing from the database per request and `summariesOf` / `summariesOfParticipations` are not called: they would fetch what the cached timeline holds. A name is the `display_name` with the person's honorific (no Arabic script, as in the other weave lists); the pane, which opens from a row, has the full names.
- **`getWeavePeriods(deps, release, timeline)` takes the timeline** and no longer reads the release's events; `WeavePeriods.counted` is gone, and `busiestIn(extent, timeline)` and the list use the one split `eventsIn(window, timeline)` (certain `extentWithin`, `maybe` `extentsOverlap`), so the header, the link's K and the list agree by construction.
- **Rows are sent whole and revealed in the browser.** The page sends every row of the window (at most the release's events, a few hundred), and the list shows 100 at a time with the same `ShowMore` button as the page of all lives (extracted to `src/client/components/show-more.tsx`; it also reveals as it scrolls into view). "Show more" counts the certain rows first and then the `maybe` ones, and stepping with the pane's Earlier / Later buttons reveals a row it reaches.
- **The people of a row** are the first three by name, in alphabetical order (the order of the release's participations is its creation order, which means nothing to a reader), then "and N more".
- **Window words** ("between 621–623 CE") are written on `maybe` rows only, when the years are a stretch. A row that is certain has its years alone.
- **"Back to the weave"** replaces "Back to the current weave" in this view: the way to the current weave is from the weave. It goes to the same window and lives as the address named (so with none, the weave opens the window's busiest people), keeping `shared`, `bands` and the display choices, and dropping `everyone`, `view` and the open event. The View menu holds only this link and Display settings: Shared moments only and the bands mean nothing here.
- **Years** stays in the toolbar and keeps `everyone=1`, so other years open their own list. "Clear" there drops the years, which leaves `everyone=1` with no window, so the weave opens with the notice.
- **The header** is the period's or the years' (M87, M93) without the weave's links: "Show all" does not apply, and the toolbar's "Back to the weave" is the way out. The header band, its title and its links are now `PeriodHeader` / `HeaderLink` / `PeriodNav` (`src/client/components/weave-v2/period-parts.tsx`), shared by the storyline and this list; the open event is `EventDetail` (pane or tray), shared the same way. On a phone the header's two links stack so they fit its 64px.
- **Notice:** `LinkNotice.everyoneNeedsWindow`, shown beside the other three. It is also said when the period or the years of the same link were themselves left out.
- **The text uses a curly apostrophe** ("Everyone’s events"), as the rest of the strings do.

**Out of scope:** drawing everyone's events on the canvas (too many threads); filtering by role, place or kind of event; search inside the list; anything on v1.

**Unit tests:**
- `getReleaseTimeline` keeps only placed events of class `event`, with their people. `getWeavePeriods` gives the same results as before when built on it.
- The everyone list for a period and for a range: certain and `maybe` split and order, counts equal to the header and to the "Everyone's events (K)" link.
- `entities=` does not narrow the list and is kept for "Back to the weave".
- `everyone=1` with no window falls back with the notice.
- Rows: date words, title, at most three names plus "and N more"; Show more reveals the next 100.
- Previous and next periods keep `everyone=1`. "Back to the weave" drops it.
- `warmRelease` warms the timeline.

**Acceptance criteria**
- [ ] From the Meccan period's header, "Everyone's events" lists every event dated in the Meccan period in time order, then those that might fall in it. Each opens in the pane on the web and in the tray on a phone.
- [ ] Years "To 610 CE", then "Everyone's events", lists every event before prophethood.
- [ ] Moving to the next period keeps the everyone list.
