# M78 — Reader v2: the "In this life" card

[← M77](m77-reader-v2-page.md) · [All milestones](README.md) · [M79 →](m79-reader-v2-people-read-as.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (model helpers) | 5 | M77 |

**Summary:** The top of v2's side column: the life's periods and events in one card, with the page-turn buttons and a way into the weave. It replaces v1's contents rail and "Where this sits in the life" in v2.

**Design:** [`docs/design/reader-v2`](../design/reader-v2/README.md), boards `Alt-TwoColumn.dc.html` (interactive: open and close periods, "+ N more") and `Dots.dc.html`.

**Scope**
- **Header row:** "In this life" heading; beside it a round weave icon button (the weave icon of `BottomTabs`, one shared icon component, not a second copy of the path) linking to the weave of this life with this event in view (`hrefs.weave` with `entities: [lifeId]`, `eventId`), labelled "Weave {life}, with this event in view". On the right ‹ *N of M* › (previous/next event in v2, disabled at the ends); N of M counts the life's events in time order, as v1 does.
- **Periods:** one section per chapter of the life's contents, in reading order, plus the events in no chapter as v1 groups them. Each header is a button (`aria-expanded`) with a chevron, the chapter's name, its years and its event count; it is red (`--rubric`) when it holds the current event. The current event's period is open on load, the others closed; each opens and closes in place (a small client component, no page load).
- **Rows in an open period:** the first 5 events, always including the current one (if it is later, show up to it), then "+ N more" which opens the rest in place. Each row is a 48px right-aligned year column, a 7px filled dot on the title's first line, and the title as a link to that event in v2. A 1px line runs through the dots' centres. The current event: red dot, bold title, `aria-current="step"`, no background box. Other dots `--faded-ink`-ish as on the board.
- **Scrolling:** the periods list scrolls inside the card at most 440px tall, and the open period's header sticks to the top of the list while its events scroll (`position: sticky` on the paper background). On load the list scrolls so the current event is visible.
- **Order:** v2 shows no time order / author's telling toggle. It reads in the order v1 opens by default (the telling when the life has one, else time order), and honours `?order=` in the address. Do not remove the telling anywhere.
- Reuse the contents data v1 already loads (`getLifeContents`, `readingOrder`, chapters) and v1's fold rule where it fits; one implementation of "first N, always keep the current one".

**Out of scope:** "x of N read" and read-event fading (not in v2), the order toggle, People and Read as (M79).

**Unit tests:** the fold keeps the current event and counts "+ N more" right; only the current period starts open; the period holding the current event is marked; the weave link carries the life and the event; ‹ › hrefs at the ends; events in no chapter get their own group.

**Acceptance criteria**
- [ ] On a 1280px window the card matches the board: dots on the line, red current dot and bold title, no box.
- [ ] Opening and closing periods and "+ N more" work without a page load, by keyboard too.
- [ ] Scrolling a long period keeps its header visible.
- [ ] The weave button opens the weave with the event in view.
