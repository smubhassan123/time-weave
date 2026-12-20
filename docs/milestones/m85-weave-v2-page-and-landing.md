# M85 — Weave v2: the page, its address, and the landing

[← M84](m84-weave-v2-storyline-layout.md) · [All milestones](README.md) · [M86 →](m86-weave-v2-storyline-canvas.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server, shared (hrefs, model, strings) | 5 | M63, M69, M76, M77 |

**Summary:** Weave v2 gets its own page, `/weaves/v2`, beside the current Weaves page and weave. With no canvas in the address it shows the new landing (1c): search and picks first, with Show weave beside the search box, and periods and suggested weaves (people only) in a side column. With lives or a period in the address it shows the canvas state's frame: the site header, the weave v2 toolbar and, for now, the current weave's list view. [M86](m86-weave-v2-storyline-canvas.md) puts the storyline in that frame.

**Design:** [`docs/design/weave-v2`](../design/weave-v2/README.md), sections "Address", "Shell" and "Landing (1c)", with `img/landing-web.png` and `img/landing-phone.png`. The README wins on behaviour, the pictures on look.

**Scope**
- **Route.** `src/app/(public)/weaves/v2/page.tsx`, a server page like `/weaves`.
  - The query is a new `weavesV2QuerySchema` (`src/shared/model`): `entities`, `period`, `open`, `as`, `cursor`, `view`, `shared`, `bands`, `release` and the display overrides.
  - `zoom`, `mode`, `from` and `to` are accepted and ignored, so v1 addresses moved across still open.
  - A query that does not parse opens the landing, as `/weaves` does today.
  - `release=` pins a release through `openLink` (archived and merged links as on the weave); without it, the current release.
- **Addresses.** `hrefs.weavesV2(release | null, query)` is the one way to build every v2 address; `release` is left out when null.
- **Shell.** The site header and footer stay on every v2 state. `isFullScreenRoute` must not match `/weaves/v2` (a test says so). The canvas state fills the width below the header and the toolbar, as M64's full-screen weave fills it below its toolbar.
- **Not indexed.** `robots: { index: false, follow: true }` while v2 duplicates v1.
- **Landing, web.**
  - Title and intro, then two columns: main `minmax(0, 1fr)`, side `400px`, gap `clamp(40px, 5vw, 80px)`, the same as the reader v2 layout. Reuse its layout CSS or move it to one shared place; never copy it.
  - Main column:
    1. "People or a period": the search box finds lives (the M63 `LifePicker` search) and periods.
    2. **Show weave · N** on the same row, to the right of the box. It is disabled until a life or a period is picked, then opens the canvas address with the picks.
    3. "Picked for this weave": a row per pick (`LifeGlyph` avatar, name, remove ×).
  - Side column:
    1. "A period": the release's periods as compact cards in a 2×2 grid (name, years, event count, a thin mark on the left), each linking to `?period={id}`.
    2. "Suggested weaves": two-line rows ("A with B", "N shared events") linking to `?entities=a,b`.
  - No "No canvas yet" box and no quick people chips.
- **Landing, phone (under 720px).**
  - Order: search box (full width), picks, periods (2×2), suggestions.
  - Show weave is a full-width 48px button pinned above the tab bar (`--screen-bottom`), with a short fade above it. The page scrolls under it and has bottom padding so the last row can scroll clear.
  - Spacing from the design README: 32px between sections, 44px rows and search box, 56px period cards, 8–10px between rows. Use the spacing tokens; the CSS scan test applies.
- **Picks.** Written with `replaceState` as on `/weaves` (no refetch per pick). A picked period shows in the picks list as one row with its years. Picking a second period replaces the first.
- **Periods list (server).**
  - `getCurrentWeavePeriods` (`src/server/public/`) lists every released period event: id, name, extent, event count.
  - For each period it also lists its busiest people, up to three: the people (entity type `person`) with the most events inside its extent. M87 uses them.
  - Cached per release with `cachePerDeploy`, and warmed in `warm-release.ts` beside the suggested weaves.
- **Suggested weaves, people only.**
  - `rankSharedPairs` takes the entity types and v2 asks for pairs of people only (`person`), so no groups (Quraysh, Anṣār) are suggested.
  - The v1 call and its cache key keep their current behaviour; v2's list gets its own cache key.
- **Canvas state, for now.** With `entities` or `period` set, the page reads the weave (`getPinnedWeave`, with the period's busiest people and extent when only `period` is given) and shows:
  - The **weave v2 toolbar**: web has life chips with "+ Add a life" on the left, and Weave / List and Share on the right, with the two halves of the toggle evenly padded. Phone has life chips and a settings button opening the View menu.
  - The current weave's **list view** (`WeaveList`) as the body. M86 replaces the body with the storyline when `view` is not `list`.
  - "+ Add a life" opens the life picker and re-reads the weave with the new pick (one read per pick).
- **Code loading.** The landing renders no weave client component, so no canvas code is sent. Check this in the build output's page chunk list and note it in the PR.
- Strings for every new label in `src/shared/strings` (`strings.weavesV2`).

**Changed after the build** (M106, Mubashir, 2026-12-20: the heading is "Add people or a period", the pairs come before the periods, and on phones Show weave is pinned only once something is picked). Earlier (Mubashir, 2026-12-11): the side column is one "Suggested weaves" list, the three periods with the most events (rows with a gilt mark) then the top three pairs of people. The "A period" cards are gone, because release 1 has 31 periods and the search already finds them all. M97 (Mubashir, 2026-12-19) changed which periods: the top-level periods with years on both sides, in time order, up to four, no longer the busiest.

**Decisions made in the build**
- **Picks and the address.** Picks are written with `replaceState` as `?entities=` and `?period=` (`hrefs.weavesV2`), so a reload shows the canvas state for those picks, as the design README's Address section says. Show weave is a link to the same address.
- **Period window.** Whenever `period` is set, the weave reads the period's extent (`from`/`to`), with the named lives, or the period's busiest people when none are named. Period ids only; there is no period slug.
- **Events inside a period.** An event counts for a period when its whole possible extent lies inside the period's possible extent, for events of class `event` only. Events with no calendar bound are never inside. Periods with no calendar bound are left out of the list; half-open periods stay, with no years.
- **Release.** Always resolved through `openLink`, with the current release number when the address is not pinned, so archived and merged links behave as on the weave. The per-release cache is `cachePerRelease` (a wrapper of `cachePerDeploy`).
- **Periods list.** The milestone's `getCurrentWeavePeriods` is `getReleaseWeavePeriods`, per release number like `getReleaseSuggestedWeaves`: the page always has the release number (pinned or current), so there is no current-release variant.
- **Most lives.** A weave holds up to `MAX_SELECTED_ENTITIES` lives, as on `/weaves`: Show weave works with exactly that many, and the lives not yet picked wait (their buttons are disabled) while a note says so.
- **Labels.** Show weave reads "Show weave · N" on web and phone, N counting lives plus the period. Search shows every match, periods first; there is no magnifier icon in the box.
- **Canvas state frame.** It fills the window's width below the header and the toolbar (`width: 100vw` with a negative inline margin in `page.module.css`, the shell's side padding kept inside it through `--page-inline`); the page clips the sideways overflow a classic scrollbar would add. The header, footer and tab bar stay. The phone View menu holds Weave / List and Display settings; Shared moments only and the bands toggles stay in the list's own controls. Share is not pinnable.
- **Shared code.** `PageColumns` (two-column layout, moved out of the reader v2 layout), `LifeChips`, `ToolbarShare`, `ViewMenuSettings` and `WeaveListBody` were extracted from the v1 toolbar and list; v1 renders as before.
- **Loading.** `weaves/v2/loading.tsx` shows the shell's loading area.

**Out of scope:** the storyline drawing (M86), the period header and "Might fall in this period" (M87), the pane and tray (M88), links from v1 to v2 (M86), any change to `/weaves` or `/r/{n}/weave`.

**Unit tests:**
- `weavesV2QuerySchema`: accepts each parameter and ignores `zoom`, `mode`, `from` and `to`.
- `hrefs.weavesV2`, with and without a release.
- `isFullScreenRoute('/weaves/v2…')` is false.
- The landing renders the search box and Show weave in one row, disabled with no picks and enabled with one life or a period, with the right count and address.
- The picks list renders and removes picks.
- Period cards link to `?period=`; suggestions link to `?entities=`.
- `rankSharedPairs` with types leaves out groups; v1's call is unchanged.
- The periods list's busiest people are people only, at most three, in count order.
- Metadata is noindex.
- The canvas state renders the toolbar and the list for `entities=`, and for `period=` with no lives (its busiest people).

**Acceptance criteria**
- [ ] `/weaves/v2` shows the landing of the design on a 1280px window and on a 375px phone, with Show weave beside the search box on the web and pinned above the tab bar on a phone.
- [ ] Suggested weaves on v2 pair people only.
- [ ] Picking lives and pressing Show weave opens the canvas state on the same page, with the site header still there.
- [ ] `/weaves` and `/r/{n}/weave` look and behave as before.
