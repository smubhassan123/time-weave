# Reader v2: reading an event

**Status:** agreed with Mubashir on 9 December 2026, to be built as a second reader beside the current one so the two can be compared.
**Source of truth:** the Design canvas "Event reading page, decluttered" (https://claude.ai/artifact/MQ3UtJNrEePJdSAur2wqqm). The files here are an export of that canvas on 9 December 2026. They load the canvas runtime (`support.js`), which is not included, so open the canvas link to see them rendered. Names, dates, counts and verse wording in the boards are sample data.

The milestones that build it are [M77–M81](../../milestones/README.md#reader-v2-mubashir-2026-12-09). The current reader ([W2](../canvas/W2-ReadLife.dc.html), [M66](../../milestones/m66-reading-page-parts.md)) stays as it is.

## Boards

| File | What it shows | Status |
|---|---|---|
| `Alt-TwoColumn.dc.html` | **Reader v2, web.** Two columns like a person's page (interactive: periods open and close, "+ N more"). | **Build this** |
| `Loading.dc.html` | A page turn: the top bar and the side column stay, only the article shows a spinner. | Build the behaviour (applies to v2) |
| `Share.dc.html` | Share without "Keep this exact edition". | Build in v2 |
| `Dots.dc.html` | Event dots before and after: 7px, filled, no border, red for the current event, on the title's first line. | Build in v2's "In this life" card |
| `Home.dc.html` | The same site bar (logo, links, search) on home and on reading pages. | Reference: home already has it; v2 keeps it |
| `Main.dc.html` | First variant: three columns (contents rail, article, right column). | Not chosen; kept for reference |
| `Phone.dc.html` | Phone layout of the first variant. | Reference only; v2's phone layout is described below |
| `canvas.json` | The canvas index, including its notes. | |

## Reader v2 in one page

**Address.** `/r/{release}/v2/lives/{id}/read/{eventId}` (and `/read` for the life's start), with the same query as today (`as=`, `order=`). Both readers link to each other ("Try the new reader" / "Back to the current reader") so the same event can be compared.

**Top of the page.** The site bar stays as on every other page (Siyar logo far left, Lives, Weaves, Qur'an, How dates work, search). Under it a breadcrumb: Lives › *the life* ▾ › *the event*; the life's name opens the life picker. The bar and the side column do not disappear or move while the next event loads: only the article shows a spinner.

**Main column, top to bottom**
1. **Title plate:** the event's title and headline on the event's page look (the picture or colour chosen in the event editor). No line above the title ("Madinah · 14 of 48" is gone), and no Arabic title line.
2. **Chips row:** date (AH · CE), age, place. At its right end a small **Read as** pill dropdown. It lists the life being read plus every other life in this event with its own headline or narrative, and is hidden when no one else has one. No "Everyone" or "Someone else…".
3. **Their part, quiet:** small uppercase label ("His part · Commander"), the part's headline and narrative in small faded serif, a thin rule on the left; no box. Left out when there is no text.
4. **The event's story**, full width of the column. Qur'an and hadith quotations stay inline where the author placed them.
5. **Passages** ("Revealed during this event", "Said during", "About"): one tinted card per passage, no rules. The reference in small semibold type on top, the meaning under it in the reading serif (wraps, never clipped), "Open ›" at the far right, centred and never overlapped.
6. **‹ Previous / Next ›** with the event titles, one rule above, none below.

**Side column (400px), top to bottom**
1. **"In this life"** card. Beside the heading a weave icon button that opens the weave of this life with this event in view. On the right ‹ *N of M* ›. Below, the life's periods (chapters), each a header button with its years and event count, red when it holds the current event. Only the current period is open at first; each opens and closes. An open period lists its first 5 events (always including the current one) and "+ N more". Each row is a 76px year column (wide enough for "1250–1300 CE" on one line; a range never breaks), a 7px dot on a thin line that passes through the dots' centres, and the title; the current event has a red dot and a bold title, with no box. On wide screens the list scrolls inside the card (at most 440px) and the header of the period being scrolled stays stuck at the top; on a phone (under 720px) it does not scroll inside, so the card grows with the page (and with the sheet it is in), and each period's header is the name on its own line with its years and count under it, at least 44px tall. A chapter's line of periods names the first three and then "and N more". In the phone reading bar's sheet (M104) the card leaves out its own "In this life" heading, the sheet's title being the same words. No order toggle (time order / author's telling) here.
2. **People in this event:** the first few people, each with their 18px avatar (`LifeGlyph`, the kind of life), name and part. "All N people ›" opens everyone in a sheet: a pop-up on wide screens and a tray from the bottom on phones, with a list that scrolls inside it. This replaces "Also alive then" and the cast at the bottom of the article.
3. **Sources** for the event.
4. **How dates work ›** link.

**Gone in v2:** "Where this sits in the life", the left contents rail and its "9 of 48 read", "Also alive then", "How we know when" and its chip link, "Before or after?", the eyebrow above the title, "Compare with someone" (the weave icon replaces it), and the share dialog's "Keep this exact edition".

**Phones (under 900px).** One column: breadcrumb, main column, then the side column's sections in the same order. The "In this life" card has no scroll limit of its own (M105). Read as stays in the chips row (it wraps under the chips when there is no room). "All N people ›" opens the bottom tray. v2 shows the site header's phone form like the other pages, and a reading bar at the foot of the screen (‹ previous, "In this life · 12 of 94" which opens the card as a sheet, next ›; hides on a scroll down, M104) in place of the tab bar (M80 had kept the tab bar); v1's phone reading chrome (compact top bar, progress slider, ‹ Contents › bottom bar) is not used, and the page turns with the reading bar's ‹ ›, the card's ‹ › and Previous / Next under the story. The breadcrumb row wraps, and on a phone the title plate is only as tall as its title, so the title shows without scrolling. Aa (the reader's display settings) and Share sit in the breadcrumb row on the web and on a phone; v2's share link always follows the latest release.

**Column gap.** `clamp(40px, 5vw, 80px)`.

## Decisions and open questions

- The author's telling (a life's editorial order) is **kept** in the app; v2 shows no toggle and reads in the same order v1 opens by default. Mubashir will decide later whether to drop the telling.
- "Before or after?" leaves the reader; the event editor shows how an event's order was worked out instead (milestone [M81](../../milestones/m81-event-order-explained.md)).
- Decided (Mubashir, 2026-12-09): the event's Arabic title field stays in the event editor. v2 does not show it; v1 still does.
- Once Mubashir has compared the two readers, a later milestone replaces v1 with v2 (or drops v2). Not planned yet.
