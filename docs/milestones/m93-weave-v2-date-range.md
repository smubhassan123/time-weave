# M93 — Weave v2: see a range of years

[← M92](m92-home-page-refresh.md) · [All milestones](README.md) · [M94 →](m94-weave-v2-everyones-events.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server, shared | 5 | M87, M90, M91 |

**Summary:** A reader can pick years, such as "from 1 AH to 10 AH" or "up to 610 CE", and see only the events of those years. This works like a period of the reader's own. Events dated for certain inside the years are woven as usual. Events whose date window only overlaps them go under "Might fall in these years". "Events before a date" is a range with only an end year.

**Design:** none beyond [`docs/design/weave-v2`](../design/weave-v2/README.md), section "A period (1b)". A range uses the period's header band, rule and "might fall" rows. It has no previous and next links.

**Scope**
- **Address.** `?since={year}` and `?until={year}` on `/weaves/v2`. Either may be left out, so one side of the range stays open.
  - Each holds a year in words, as "Jump to…" reads it: "1 AH", "622 CE", "44 BCE", or a bare number in the reader's bare era. Use `readYear` from `src/shared/calendar`, the parser `parseJump` already uses. Don't write a second date parser.
  - Both years count in full. `since=1 AH` starts at the first moment of 1 AH, and `until=10 AH` ends at the last moment of 10 AH. "Before 5 AH" is `until=4 AH`.
  - The new names are on purpose. v1's `from` / `to` are axis seconds and only scroll the view, and v2 still ignores them (M85). A v1 address pasted into v2 must never read as a range.
  - With `period=` as well, the period wins and the years are dropped, with the notice "This link names a period and years, so only the period is shown."
  - Words that are not a year, or a `since` after the `until`, are never a 404. The years are dropped with the notice "The years in this link could not be read, so they are left out." The page then opens as if they were not there.
- **Lives.** With `entities=`, those lives. With none, the range's busiest people, up to three, counted the same way as a period's.
  - Move the counting in `getWeavePeriods` (`src/server/public/weave-periods.ts`) into one shared helper, `busiestIn(extent, …)`. Periods and ranges both use it.
  - Don't add a second read of the release. The helper works on what the periods reader already holds.
- **Read.** The range is the weave's window, through the `from` / `to` window `getPinnedWeave` already takes (as M87 does). The layout's period mode (M84) splits the rows into certain and `maybe` against the range's extent.
  - Certain means the event's whole possible extent is inside the range (`extentWithin`). `maybe` means it only overlaps (`extentsOverlap`).
  - An open side holds everything on that side, as an open-sided period already does.
- **Header.** The period header band of M87, with the range as its title: "1 AH – 10 AH", "Up to 610 CE" or "From 11 AH". Use the reader's Display settings calendar for the words. Under it, "N events · M might fall here" and a "Show all" link that drops `since` and `until` and keeps the lives drawn and the display choices.
  - No previous or next links, and no period bands, inside a range.
  - The rule's heading reads "Might fall in these years (M)".
- **Choosing years.**
  - **Toolbar:** a "Years" button in the weave v2 toolbar, after the lives. On the web it opens a small dialog (`DialogShell`, M61). On a phone it opens a `Sheet` (M69, `fixedHeight` as in M91).
  - **Fields:** "From" and "To", both optional, placeholder "e.g. 1 AH or 622", filled from the address.
  - **Buttons:** "Show these years" and "Clear". Clear drops both and keeps the lives.
  - **Bad input:** words that are not a year show an inline error under that field, "Type a year, like 5 AH or 625 CE", and nothing changes. A From after the To shows "From must come before To".
  - **Landing:** under the periods list on the landing (1c), a "Pick years" row opens the same dialog. Applied with no lives, it opens the range with its busiest people.
- **Share.** The share link keeps `since` and `until`, as it keeps `period`.
- **Phone.** Same order as a period. The header band is under the toolbar and scrolls with the canvas.
- Strings in `strings.weavesV2`. Schema change in `weavesV2QuerySchema` (`src/shared/model/public-api.ts`).

**Decisions** (made while building; the scope above is otherwise as written)
- **One `Sheet`.** `DialogShell` does not exist (M69 made it `Sheet`, as M83 notes), so the Years dialog is one `Sheet`: a small centred card on the web and a bottom sheet on a phone. It does not use `fixedHeight`: that is for sheets with a search box whose results change as you type (M91), and it would make a 640px card (and a nearly full-screen phone sheet) for two fields. Only an inline error line changes its height.
- **The years are read by `readYearRange`** (`src/shared/calendar/year-window.ts`), which calls `readYear` for each side and returns the extent (first moment of `since`, last moment of `until`, an exclusive upper bound like every year's span) or what is wrong with each side. The page and the dialog both use it. `labelYearEdges` words the year each end is in, in both calendars, for the title.
- **A bare number** in an address is read in the first calendar of the address's own `dates=`, else AH, since the page cannot see the reader's Display settings (FU-249). The dialog reads a bare number in the reader's first calendar and writes the year with its era, so the address is the same wherever it is opened. The title carries both calendars and the reader's setting picks (`DateLabel`).
- **`busiestIn(extent, counted)`** (`src/server/public/weave-periods.ts`) counts what the periods reader already holds: `WeavePeriods.counted`, the placed events with their extents and people, and the people's names. It replaces the loop inside `getWeavePeriods`, so a period and a range count by one function and the release is read once. M94 replaces `counted` with the cached timeline.
- **`extentWithin`, `extentsOverlap` and `compareBounds` moved** from `src/server/public/extent.ts` to `src/shared/model/extent.ts`, since the layout in the browser splits certain and `maybe` with them too.
- **Range in the layout:** `layoutStoryline` takes `range` (an extent) beside `period`; both give the header band, the rule and the `maybe` rows, and no period bands. The canvas takes `range` beside `period`, with one header and no previous or next links for a range.
- **Show these years** with both fields empty is Clear. The Years button is in the toolbar's own row, after "+ Add a life" and always in view; applying keeps the lives drawn and the display choices, and a `period=` gives way to the years.
- **Notices** are two more fields of `LinkNotice` (`periodAndYears`, `unreadableYears`), shown beside `unknownPeriod`. With `period=` the years are dropped whether or not they read.

**Out of scope:** months or days (whole years only); dragging on the canvas to pick years; anything on v1; filtering lives by whether they were alive in the range (an "Alive then" filter waits until more death dates are filled in); everyone's events in a range (M94).

**Unit tests:**
- `since` / `until` parse through `readYear`; each side may be absent; both years count in full.
- v1 `from` / `to` are still ignored by v2.
- Bad words, or `since` after `until`, drop the range with the notice. `period=` with years drops the years with its notice.
- No lives: the busiest people of the range come from the shared `busiestIn`. Periods give the same busiest people as before (no change to M85/M87 results).
- Certain and `maybe` split matches `extentWithin` / `extentsOverlap`, including an open side.
- The header title words for both sides, only `since`, and only `until`. Counts match the rows drawn.
- The Years dialog: fills from the address, shows inline errors, Apply builds the address, Clear drops both and keeps the lives.
- No previous or next links and no period bands in a range.

**Acceptance criteria**
- [ ] "To 610 CE" with the Prophet ﷺ and Khadījah shows only their events before prophethood, with any whose window crosses 610 under "Might fall in these years", on the web and on a phone.
- [ ] "From 1 AH to 10 AH" with no lives opens the busiest people of those years.
- [ ] "Show all" returns to the whole weave of the same lives.
- [ ] A link with unreadable years opens the weave without them and says so.
