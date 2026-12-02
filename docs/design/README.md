# Time Weave: locked screen designs

**Status:** locked for implementation, 2 December 2026.
**Source of truth:** the Design canvas "Time Weave Screens" (https://claude.ai/artifact/UTArjR8XAtnHnd1CeVL4yV), page **v2 · Read first, then weave**. The files in [`canvas/`](canvas/) are an exact export of that canvas at lock time.

These designs implement [`time-weave-plan.md`](../../time-weave-plan.md). Two parts of the plan they rely on are not on `main` yet:

- **Shared events and perspectives** (plan section 2.9: one event, one participation per entity with its own headline and narrative) is on the branch `plan/shared-event-perspectives`.
- **The rich-text story editor** (Tiptap) is described in the plan's rich-text section, which was still being drafted when these designs were locked.

## How to read the files

Each `*.dc.html` file is one artboard in the canvas's Design Component format: HTML with inline styles, `{{…}}` template holes, and a small `Component` class whose `renderVals()` supplies the data. They load `./support.js`, which is the canvas runtime and is not included here, so open the canvas link to see them rendered and to use the interactive ones. [`canvas/canvas.json`](canvas/canvas.json) is the canvas index: each board's title, position, size and page.

All names, dates, ages and counts in the boards are **illustrative sample data**. Text in square brackets, such as `[page]` or `[Lecture title]`, is a placeholder for the author's real content.

## The model in one paragraph

A reader starts with **one life** and reads it event by event, like the chapters of a book. Each event names who else shared it, and those lives can be **woven in**. The multi-life view is a **free canvas**: time runs **top to bottom on both web and mobile**, each life is a thread, and threads drift together at shared events, joined by a gilt stitch. A fixed red **reading line** marks the moment under it: dots crossing it light up, and a panel shows who was alive, their age ranges, offices and the era. Opening a shared event from someone's thread reads it **as that person**: their part first, then the shared account, then everyone else. Nothing depends on gestures alone; every action has a visible button. Uncertain dates are drawn honestly: a dot stretches across every moment it could have happened, and undated events are shown by order only.

## Visual language

| Token | Value | Use |
|---|---|---|
| Ground | `#FAF7F2` | Page background (warm off-white) |
| Paper | `#FFFDF9` | Cards, panels, sheets |
| Ink | `#2A2420` | Text, primary buttons |
| Faded ink | `#5C5249` | Secondary text |
| Rubric | `#C2462B` | The reading line, focus, selection |
| Gilt | `#B08A3E` | Stitches joining a shared event |
| Wash | `#EFE8DB` / `#E8DFCC` | Period bands |
| Night plate | `#1E2340` | Event header theme |
| Thread pigments | `#34548F` `#2F7466` `#946A1E` `#6E5543` `#6B4C7E` `#A04E6E` `#4E5F6E` | One per life in a view |

Type: **Newsreader** for titles and reading, **Inter** for the interface, dates and roles, and **Amiri** for Arabic names, always bidi-isolated. The full set of marks (known day, known month or year, sometime-between, after or before, span, uncertain span, frayed life ends, continues, shared moment, period, undated, approximate, date being worked out, reading line) is on the `Main` board.

## Boards

### Language and flows

| File | What it shows |
|---|---|
| `Main.dc.html` | Design language: principles, marks, zoom behaviour, materials, type |
| `Flows.dc.html` | Flows 1–5: read one life, bring in another, explore the weave, life at a moment, add an event |
| `Flows-More.dc.html` | Flows 6–9: read an event from someone's side, get oriented, find/adjust/share, author tools |

### Web reader

| File | What it shows |
|---|---|
| `W1-Home.dc.html` | Home: value-first headline, continue reading, start with a life, how it works, weaves, paths |
| `W2-ReadLife.dc.html` | Reading one life: contents rail, event as an article, his part first, others in this moment, next/previous |
| `W2b-People.dc.html` | Everyone in an event: search, filter by part played, grouped list, weave several in |
| `W3-Canvas.dc.html` | Weave canvas (interactive): scroll-linked reading line, hover previews, continuous zoom, "spread them out", shared-only filter, right pane |
| `W4-CanvasEvent.dc.html` | W3 with Uḥud open in the pane, read as ʿAlī |
| `W4b-CanvasZoomed.dc.html` | W3 zoomed into a crowded stretch: roles on labels, Hijri month ticks |
| `W7-Person.dc.html` | A person's page: name parts, summary, life at a glance, chapters, shared most with, undated events |
| `W8-Perspective.dc.html` | Badr read as ʿAlī: perspective switch, sub-event, paged participants, how we know, before or after |
| `W9-Undated.dc.html` | Undated events as a branching order, never as dates |
| `W10-List.dc.html` | List view: the weave as an accessible table |
| `W11-Search.dc.html` | Search across name forms, accents and Arabic script, grouped results |
| `W12-Settings.dc.html` | Display settings, share dialog with edition pinning and data download, old/archived link notices |

### Mobile reader

| File | What it shows |
|---|---|
| `M1-Home.dc.html` | Home |
| `M2-Read.dc.html` | Reading one life, with ‹ Contents › buttons |
| `M2b-People.dc.html` | Everyone in an event |
| `M3-Contents.dc.html` | Contents of a life |
| `M4-Compare.dc.html` | Compare with…: from this event, shared the most |
| `M5-Canvas.dc.html` | Weave canvas (interactive): reading line, docked focus card with ‹ › |
| `M5b-CanvasZoomed.dc.html` | M5 zoomed in |
| `M6-CanvasEvent.dc.html` | Event opened from the weave |
| `M9-Person.dc.html` | A person's page |
| `M10-Perspective.dc.html` | Badr read as ʿAlī |
| `M11-Undated.dc.html` | Undated events |
| `M12-List.dc.html` | List view |
| `M13-Search.dc.html` | Search |
| `M14-Settings.dc.html` | Display settings and share |

### Author tools

| File | What it shows | Build? |
|---|---|---|
| `W6t-NewEvent-Tiptap.dc.html` | Event editor with the Tiptap rich-text editor | **Build this** |
| `M8t-Story-Tiptap.dc.html` | Mobile story editor, Tiptap | **Build this** |
| `W6-NewEvent.dc.html` | Event editor with Markdown write/preview, per-participant headline, account, sources, preview-as, split into a sub-event | Reference only |
| `M8-NewEvent.dc.html` | Mobile add-event with a contradiction | Reference only |
| `W13-Workspace.dc.html` | Workspace: clashes, pending dates, draft/ready, import, publish, release history | Build |
| `W14-EntityEditor.dc.html` | Person editor: name parts, honorific, image rules, birth and death rules, duplicates | Build |
| `W15-PathEditor.dc.html` | Reading-path editor: order, notes, perspective per path and per step | Build |

### Superseded (v1, kept for history)

`W2-Weave`, `W3-Moment`, `W4-Woven`, `W5-Event`, `M2-AddLives`, `M3-Weave`, `M4-Peek`, `M5-Moment`, `M6-Event`, `M7-Path`. These are the first round of designs with fixed lanes and time running left to right. They are not to be built.

## Out of scope for these designs

Reader accounts, bookmarks and saved comparisons (MVP 2), the map view (deferred in the plan), and author tools on mobile beyond the event and story editors.
