# Weave v2: a storyline down the page, opened from the Weaves page

**Status:** agreed with Mubashir on 10 December 2026. It will be built as a second weave beside the current one, so the two can be compared.

**Source of truth:** the page "Siyar weave directions" (https://claude.ai/artifact/APBEdqjRARJ9d6S1VXoCaR). [`directions.html`](directions.html) is a copy of that page as of 10 December 2026. It is self-contained, so open it in a browser; the mockups are drawn by its script and you can click them. The chosen parts are **1b** (the vertical storyline, with periods, the event pane and the phone tray) and **1c** (the weave opens inside the Weaves page). Directions 2 to 5, and the across layout of direction 1, are kept for reference only. Names, dates and counts in the mockups are a rounded sample of release 1.

The milestones that build it are [M84–M88](../../milestones/README.md#weave-v2-mubashir-2026-12-10). The current weave (`/r/{n}/weave`, [W3](../canvas/W3-Canvas.dc.html), M38–M41, M47, M56, M63–M65) and the current `/weaves` page stay as they are.

## Pictures

| File | What it shows |
|---|---|
| `img/today-web-multi.jpg`, `img/today-web-single.jpg`, `img/today-phone-multi.jpg`, `img/today-phone-single.jpg` | The current weave on 9 December 2026, release 1, for comparison |
| `img/landing-web.png`, `img/landing-phone.png` | The Weaves v2 page before the canvas opens (1c) |
| `img/storyline-web.png` | The storyline on the web with an event open in the pane (1b) |
| `img/storyline-phone.png`, `img/storyline-phone-tray.png` | The same storyline on a phone, and the tray an event opens in |
| `img/period-web.png`, `img/period-phone.png` | One period picked |

## Why

Most events in release 1 are dated "sometime between" two years, often a decade apart. The current weave draws each of these date windows as a full-height dashed bracket. On top of that, periods with uncertain edges are hatched, labels are hidden or cut short, four controls float over the drawing, and the scale is uniform. As a result, one life reads as a fence of lines. Weave v2 puts words first: rows of events in time order, with dates written out instead of drawn as shapes.

## Weave v2 in one page

### Address

The address is `/weaves/v2`, a page that holds both the landing and the canvas.

| Query | Shows |
|---|---|
| none | The landing (below). No canvas code is loaded. |
| `?entities=a,b` | The canvas for those lives. This is the same parameter `/weaves` already uses for picks. |
| `?period={eventId}` | The canvas for one period event. Until the reader picks lives, its threads are the period's busiest people (up to three). `entities=` can be given as well. |
| `&everyone=1` (M94) | With `period=` or `since` / `until`: the list of every event of those years, whoever took part, in place of the canvas. `entities=` stays in the address for "Back to the weave" but does not narrow the list. Without a period or years it is dropped with a notice. |
| `&open={eventId}&as={id\|everyone}` | The event open in the pane (web) or the tray (phone), with the same meaning as today. |
| `&cursor=event:{id}` | The canvas opens scrolled to that event's row. |
| `&view=list`, `&shared=1`, `&bands=` | The same meaning as on the current weave. |
| `&release={n}` | Pins a release, for shared links. Without it, the current release. |

`zoom`, `mode` (lanes or merged), `from` and `to` have no meaning in v2: they are ignored, and the page still opens. Both weaves link to each other ("Try the new weave" / "Back to the current weave") with the lives, the open event and `as` kept. While v2 duplicates v1 it is not indexed.

### Shell

The Siyar site bar (logo, Lives, Weaves, Qur'an, How dates work, search) stays the same on every v2 screen, canvas included. The canvas fills the page below the site bar and the weave's own toolbar. Unlike the current weave (M64's `isFullScreenRoute`), the header is never hidden. On phones the tab bar stays.

### Landing (1c)

**Web.** Two columns, split the same way as the reader v2 page: main `minmax(0, 1fr)`, side `400px`, gap `clamp(40px, 5vw, 80px)`.

The title "Weave lives together" and a one-line intro come first. Under them:

- **Main column**
  1. "Add people or a period" (M106): a search box that finds lives and periods.
  2. On the same row, to the right of the search box, the **Show weave** button, labelled with the number picked ("Show weave · 2"). It stays on that row however many lives are picked. It is enabled once at least one person or a period is picked, and opens the canvas for the picks.
  3. "Picked for this weave": one row per pick (avatar, name, remove ×). The list grows downwards.
- **Side column:** one section, "Suggested weaves", a list of two-line rows that each open the canvas (Mubashir, 2026-12-11; this replaces the separate "A period" cards in the pictures):
  1. The top three pairs of **people only, never groups** (for example, not the Quraysh or the Anṣār): "A with B", then "N shared events". Pairs come first (M106).
  2. Then the periods (M97: the top-level ones, in time order): the name, then years and event count, with a thin gilt mark on the left. Every period is also found through the search. "Pick years" comes last, with the periods.

**Phone.** Everything stacks in this order: search box (full width), Picked for this weave, Suggested weaves. **Show weave** is a full-width button pinned above the tab bar once a life or a period is picked (M106; before that nothing floats over the suggestions, and the page has no room reserved for it); the page scrolls under it, with a short fade above the button. Spacing is roomy, so the page feels light and is easy to use:

- 32px between sections.
- 44px search box and pick rows, 56px suggestion rows, a 48px button.
- 8–10px between rows.

**Gone from the landing:** the "No canvas yet" box and the quick people chips.

**Moving between states.** Picks are written to the address with `replaceState`, as today, so picking does not refetch. The landing's picks use the canvas parameters (`entities=`, and `period=` for a picked period), so reloading the address shows the canvas for those picks. A period always brings its extent into the canvas, whether or not lives are named. Show weave or a suggestion is a soft navigation to the canvas address on the same page. The header and shell stay, and only the canvas streams in behind the existing spinner.

### The storyline canvas (1b)

The canvas is one vertical storyline that scrolls, drawn the same way on the web and on a phone; the phone is only narrower. Time runs down the page.

**Toolbar** (under the site bar):

- **Web:** a chip per life (the life's avatar, ringed in its thread's pigment, and name; M89 — v1's chips keep the dot) and "+ Add a life" on the left. Weave / List and Share are on the right. In the Weave / List toggle the two halves are evenly padded.
- **Phone:** the life chips, then a settings button that opens the View menu. The menu holds Weave / List, Shared moments only, the Revelation and Hadith bands, and Display settings.

**Rows.**

- Each event is one row, in time order. Spacing follows the order of events, not a true scale: rows are 46px apart on the web and 40px on a phone, plus a little more for the years between them (0.3 of a row per year, counted up to 6 years).
- A gap of 2 years or more is labelled between the rows ("5 years"), in small grey upright sans-serif. A labelled gap is at least 2.2 units tall so its label has room; the step stops growing at 6 years, so a longer gap is no taller.
- Every title is printed in full, never cut or hidden. A title is bold for a key event and for the selected one.

**Dates.**

- **Web:** dates are a right-aligned column before the titles ("624", "589–591").
- **Phone:** the date is a small line under the title ("2 AH · 624", "between 589–591").
- A date is never underlined, bracketed or hatched. A window shows only as the dashed outline of its dots.

**Passages.** An event with passages shows a gilt count after its title ("3 passages").

**Threads.**

- Each life is one thread in its own column (36px apart and 3px thick on the web; on a phone the spacing and thickness shrink as more lives are drawn: 28px and 3px for 1–3 lives, 20px and 2.5px for 4–6, 12px and 2px for 7–10, 10px and 1.5px for 11–20), with its initial at the top.
- A thread runs from its birth row to its death row. Uncertain or undated ends fray (dashed), as in M65. A life with no dated lifespan runs from its first event to its last.
- A life's own event is a 4.5px dot on its thread: filled with the life's pigment for a key event, paper for others, and with a dashed outline when its date is a window.

**Shared moments.**

- When two or more drawn lives share an event, their threads bend into one column and meet at a **solid gilt knot**: one opaque dot of constant size (8px radius on the web, 7px on a phone, with a paper ring), whoever is in it. The threads run into it and out again over about 13px.
- A key shared event has a small paper centre.
- Lives are ordered to keep crossings few.

**Selected event.** The open event's row has the second wash colour behind it and a 2px rubric line above it; its knot gets a rubric ring. This replaces the reading line. `cursor=event:` scrolls to a row.

**Periods.**

- **Web:** alternating washes behind the rows of each period, with the period's name at the right edge of the band, in italic, then "years · N events" and a "See this period ›" link.
- **Phone and narrow windows (under 760px):** a 14px strip at the left edge, the name and years written down it, the whole strip a link.

**Nothing floats over the canvas.** There is no zoom, no "Shared moments only" pill (it is in the View menu), no hidden-labels note and no "Spread them out". Brackets, hatching, the crowd pill and label packing are not used in v2.

**List view.** `view=list` shows the current weave's table (W10) for the same lives, filter and open event.

### A period (1b)

- **Picking a period:** a landing card, "See this period" on the canvas, or the strip on a phone. The address becomes `?period={id}`.
- **Header:** a wash band at the top with the period's name, "years · N events · M might fall here", and a "Show all" button that returns to the whole lives.
- **Events in the period:** events dated for certain inside the period are woven as usual. Threads that began before the period fray in at its top.
- **"Might fall in this period (M)":** listed under a rule below the weave. These are events whose date window only overlaps the period. They get dashed dots on their lives' columns and their dates in words.
- **Moving on:** links to the previous and next periods ("‹ Meccan period", "Caliphate ›") sit at the bottom.

### An open event

**Web: a pane on the right.**

- Clicking a row opens the event there. The pane shows:
  - "Selected event" in rubric, and on the same line at the right the three round buttons (M89): earlier event, later event (up and down arrows, `aria-label` "Earlier event" / "Later event"; disabled at the ends, in the canvas's order) and close.
  - The title, on its own line under them at the full width of the pane.
  - The date and the period.
  - The people in it, each with avatar, name and part.
  - The opening lines and the passage count.
  - "Read this event", which opens reader v2 in a new tab (`target="_blank"`) so the weave stays as it is, with a small external-link icon after the words and "(opens in a new tab)" for screen readers (M89).
- **Resizing:** the bar between the canvas and the pane can be dragged, or focused and moved with the arrow keys (24px a step). The canvas narrows to 520px and then scrolls sideways; the pane keeps at least 240px and scrolls its own text.

**Phone: the tray slides up.** Tapping a row slides the bottom tray up (the shared `Sheet` from M69) with the same content. The handle or a tap outside it closes the tray.

The open event is in the address (`open=`, `as=`) in both cases.

Details the mockups do not draw (M88):

- **People and opening lines** come from the event's own route, as the current weave's pane reads it. The weave's lives are listed first, in lane order, then the others, up to six or all the weave's lives, with "N more in the full story". The opening lines are the event's summary, or else the first five lines of its text, faded out where they stop; the pane never shows the whole story.
- **Close.** The pane and the tray each have a round close button, to the right of the arrows on the rubric's line, as well as the tray's handle, a tap outside it, and Escape (in the pane, Escape while focus is inside it). Closing gives focus back to the row.
- **Width.** The pane keeps at least 240px and leaves the canvas at least 200px of its own row, which scrolls sideways under 520px of drawing. A click on a row does not scroll the canvas; the arrows do, to the row they step to.
- **`as=`** is kept in the address only while an event is open; "Read this event" reads as that life when it is in the event, and else as the first of the weave's lives in it.

## Decisions

- **1b + 1c chosen** (Mubashir, 2026-12-10). This replaces the exploration's first recommendation (direction 3, chapters with presence rails).
- **Built beside v1.** Weave v2 is built as a second weave at `/weaves/v2`, like reader v2. The current weave, the current `/weaves` page and their links stay unchanged, apart from a link to v2.
- **Replacing v1 is a later, unplanned milestone.** Once Mubashir has compared the two, that milestone would:
  - move v2 to `/weaves`;
  - redirect `/r/{n}/weave?…` to `/weaves?release={n}&…`;
  - point every weave link (home, reader, person page, Compare) at it;
  - retire the v1 layout code (brackets, crowd, `groupDense`, label packing, zoom).
- **Header on every screen** (Mubashir, 2026-12-10): the site bar stays on the weave, too. v1 keeps its M64 behaviour until it is replaced.
- **Suggested weaves are people only** (Mubashir, 2026-12-10). v2 asks for pairs of people (`entityType` `person`); v1's list is unchanged.
- **One side column** (Mubashir, 2026-12-11): release 1 has 31 periods, so the landing no longer lists them all as cards. "Suggested weaves" holds the top three pairs and then the periods (M106: pairs first); the search finds every period and life.
- **Knots** are a constant-size, opaque gilt dot that threads converge into and diverge out of (Mubashir, 2026-12-10).
- **Cost** (from the exploration):
  - The landing loads no canvas code, because Next sends a client component's code only when it is rendered.
  - Opening the canvas is a soft navigation.
  - The weave read stays cached per release and selection.
  - Adding a life on the open canvas re-reads the weave once per pick.
  - The period list is a short cached read per release.
