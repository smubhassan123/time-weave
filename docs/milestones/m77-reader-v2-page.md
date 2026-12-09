# M77 — Reader v2: the page, its address, and the main column

[← M76](m76-logo-and-avatars.md) · [All milestones](README.md) · [M78 →](m78-reader-v2-in-this-life.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (hrefs, strings) | 5 | M66, M69, M76 |

**Summary:** A second event reading page, "reader v2", at its own address beside the current reader, so Mubashir can read the same event both ways and compare. This milestone builds the page shell, the address, the switch between the two readers, and the main column. The side column's "In this life" card is [M78](m78-reader-v2-in-this-life.md); People in this event and Read as are [M79](m79-reader-v2-people-read-as.md); phones and share are [M80](m80-reader-v2-phone-share.md).

**Design:** [`docs/design/reader-v2`](../design/reader-v2/README.md), board `Alt-TwoColumn.dc.html` (web) and `Loading.dc.html` (page turns). The README there is the written spec; the board wins on look, the README on behaviour.

**Scope**
- **Address.** `/r/{release}/v2/lives/{id}/read/[[...event]]`, the same params and query (`as=`, `order=`) and the same link handling as v1 (`openLink`, archived links, redirect to the opening event, `LinkNotices`). A new `hrefs.lifeReadingV2` beside `hrefs.lifeReading`, with the same arguments. `/latest/…` forwards the v2 address like any other (check `latest/[[...rest]]/route.ts`).
- **v1 is unchanged**, apart from one small link on its reading page, "Try the new reader", to the same event in v2. v2 has "Back to the current reader" to the same event in v1. Both keep `as=` and `order=`.
- **Shell.** v2 keeps the site header (logo, links, search) like every non-reading page: `isReadingRoute` must not match the v2 path. Under the header a breadcrumb `Lives › {life} ▾ › {event}`; the life's name opens the existing life picker (`LifeSwitcher`/`LifePicker` in the shared `Sheet`) and choosing a life opens it in v2.
- **Page turns keep the bar.** Turning to another event must not blank the header, breadcrumb or side column. v2's read page has **no `loading.tsx` and no `layout.tsx`**. A `loading.tsx` at or above the page would show its fallback in place of the whole page on every turn (the catch-all changes), and a layout cannot see the event, `order` or `as` (it gets no `searchParams` and no child params), while the breadcrumb ends in the event's title and the contents depend on `order`. Instead the page waits only for what is kept per release (`openReading`: the life's contents in the order asked for; the list of lives for the picker) and draws the breadcrumb and both columns' frame from it. The event's own reading is started once and given to two async components, each in its own `Suspense` boundary keyed by the event: the article (fallback `LoadingArea`) and the side column's sources (quiet, empty fallback). So a turn keeps the old screen until the new frame arrives, then only the article shows a spinner. `src/app/(public)/loading.test.tsx` lists such pages as `STREAMING_PAGES`, requires them to have a `Suspense` and a `LoadingArea` and no `loading.tsx` above them, and still requires one for every other data page.
- **Shared with v1.** Opening the link, choosing the contents' order (`contentsOf`), finding the event the page opens at, redirecting to it, the page title and the time-order position saved by `ReadingProgress` live in one helper, `r/[release]/open-reading.ts`, which both pages call with their own address (`hrefs.lifeReading` or `hrefs.lifeReadingV2`).
- **Not indexed.** While v2 duplicates v1, its page has `robots: { index: false, follow: true }` in its metadata (`generateMetadata` wraps `readingMetadata`).
- **Layout.** Two columns: main `minmax(0, 1fr)` and side `400px`, gap `clamp(40px, 5vw, 80px)`, as on the person page. Reuse `ReadingLayout` if it fits, else a v2 layout module; no copy of the person page's CSS.
- **Main column**, in order, reusing the current reader's pieces (`ReadingArticle` parts: `PartSection`, `Passages`, `RichText`, `DateLabel`, page looks), refactored where needed so v1 and v2 share them rather than copying:
  1. Title plate on the event's page look, title and headline. No eyebrow, no Arabic title line.
  2. Chips: date, age, place (the chips v1 shows, minus the "How we know when" link chip). Leave room at the right end for Read as (M79).
  3. Their part, quiet: small uppercase label with the role, headline and narrative in small faded serif, a 2px left rule, no box; left out when `partHasText` is false.
  4. The event's story (unchanged rendering, quotations inline).
  5. Passages as tinted cards: reference small and semibold, meaning below in the reading serif, "Open ›" at the far right and vertically centred; text wraps and never runs under "Open ›" (no ellipsis; `ellipsis.test.ts` still applies). Grouped under their relation headings as now.
  6. ‹ Previous / Next › with titles, one rule above.
- **Side column (this milestone):** Sources for the event, then "How dates work ›". Placeholders for M78/M79 are not needed; those milestones add their sections above.
- **Not in v2:** Where this sits, Also alive then, How we know when, Before or after?, Compare with someone, the left contents rail and "x of N read". Their components stay for v1.
- **Where the switch links are.** v1: first in the aside, above "Where this sits" (the one change to v1). v2: at the right end of the breadcrumb row, so the side column holds only what the board lists. Both open the same event with `order=` and `as=` as the address has them.
- **Side column sources.** The sources of their part (when it has any) come before the sources for the event, as in v1, so a citation in the part's text still has its entry to link to.
- **Content v1 has and the board's list does not: kept.** v2 would otherwise drop it. "Within this event" (events placed inside it, `Within`, with the page's `EventPlace`) follows the story, and the event's PDF documents (`Documents`) follow the passages, before ‹ Previous / Next ›. Both are the current reader's own components, exported from `reading-article.tsx`, so they look as v1 draws them.
- Strings for every new label in `src/shared/strings`.

**Out of scope:** the In this life card (M78), people and Read as (M79), phone layout and share (M80), any change to v1 beyond the one link, removing anything from v1.

**Unit tests:** `hrefs.lifeReadingV2` (with and without event, `as`, `order`); the v1↔v2 links keep event, `as` and `order`; `isReadingRoute` is false for a v2 path; the page renders title plate, chips, quiet part (and leaves it out when empty), story, events within it, passage cards with "Open ›" after the text, documents, Previous/Next; v2's metadata is `noindex`; v2 renders none of Where this sits, Also alive then, How we know when, Before or after?, eyebrow.

**Acceptance criteria**
- [ ] The same event opens in v1 and v2 by swapping the address, and each links to the other.
- [ ] v2 shows the site header and the breadcrumb, and choosing a life in the breadcrumb opens it in v2.
- [ ] Turning the page in v2 leaves the header, breadcrumb and side column in place; only the article shows a spinner.
- [ ] The main column matches the board in order and look on a 1280px window.
- [ ] v1 looks and behaves as before.
