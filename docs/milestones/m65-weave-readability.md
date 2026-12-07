# M65 — Weave readability with uncertain dates

[← M64](m64-weave-canvas-layout.md) · [All milestones](README.md) · [M66 →](m66-reading-page-parts.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI (weave) | 5 | M38, M47 |

**Summary:** A weave stays readable when many events have decade-wide dates and some lives have no birth or death.

From the reader-screen review (item 5, Mubashir, 2026-12-06). Release 1 shows it: wide windows draw as full-height pills that merge into a block, rotated period labels collide, and lives with no known lifespan get no thread.

**Scope**
- An event whose possible window is longer than a threshold relative to the view (for example over a third of the years in view) draws as a faint bracket beside its thread with its title at the bracket's start, not as a pill. It is left out of the "N events close together" count.
- A life with no birth or death draws a frayed thread (the Main board's "frayed life ends") from its first event's earliest date to its last event's latest date; its header says "Dates of birth and death not known" instead of "No dates are known for this life".
- Rotated period labels on the canvas edge are staggered so two never overlap; a label that cannot fit is dropped at that zoom.
- "On the line" lists the events under the line with the narrowest windows first, and wide ones under "Possibly on the line" folded.
- Labels never overlap another label or the "Spread them out" popover.

**Decisions:** A window is a bracket when it is drawn taller than 260 pixels (`BRACKET_MIN_PX`, about a third of a laptop-high view), at the zoom alone, so the layout never depends on the scroll. Brackets stand in up to three columns beside the thread (a shared one in each life, with no stitch) and are never gathered into a period. A life with no birth or death and with events that bound both sides gets a thread, hatched from end to end (nothing in it is certain), in lanes only. Period names are staggered in up to three columns by their estimated length and a name that fits in none is left out. "On the line" lists what crosses for certain, narrowest window first, then folds what only possibly crosses under "Possibly on the line (N)"; a wide event whose solid core crosses the line stays in the first list, last. The pill hides the labels and names under its strip of the canvas. The weave's notes moved into the canvas (what the zoom leaves out, floating) and the View menu (the legend, a disclosure), so the page no longer scrolls under the full-screen weave (FU-215).

**Unit tests:** the bracket threshold; frayed thread bounds from events; label staggering never overlaps in a fixture with five bands; On-the-line ordering.

**Acceptance criteria**
- [ ] Weaving the Prophet ﷺ, Abū Bakr, ʿUmar and ʿAlī in release 1 shows four threads.
- [ ] At Badr, "On the line" lists Badr before decade-wide events.

**Content (not code):** birth and death rules for the main companions, and tighter dating rules (Badr is 17 Ramaḍān 2 AH).
