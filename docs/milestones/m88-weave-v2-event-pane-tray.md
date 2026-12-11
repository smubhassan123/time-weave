# M88 — Weave v2: the event pane on the web and the tray on phones

[← M87](m87-weave-v2-periods.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (strings) | 5 | M86 |

**Summary:** Clicking an event on the weave v2 canvas opens it in a pane on the right on the web, and the canvas and pane can be resized against each other. On a phone, tapping an event slides up the bottom tray. Two small arrow buttons beside the title step to the earlier and later event.

**Design:** [`docs/design/weave-v2`](../design/weave-v2/README.md), section "An open event", with `img/storyline-web.png` and `img/storyline-phone-tray.png`. In `directions.html` section 1b, the pane, its resize bar and the phone tray all work.

**Scope**
- **What it shows.** The same content in the pane and in the tray:
  - "Open event" in rubric (M89 changed it to "Selected event").
  - The title.
  - The date in both calendars and its period name.
  - The people in it: `LifeGlyph` avatar, name, part, with the drawn lives first.
  - The opening lines of the event's story.
  - The passage count in gilt.
  - "Read this event" (M89: in a new tab, with an external-link icon), which opens the reader v2 address at this event (`hrefs.lifeReadingV2`, read as the `as=` life or the first drawn life in it).
  - Reuse the current weave's pane parts (`weave-pane.tsx`, `use-pane-event.ts`) for the data and the read-as choice, refactoring so v1 and v2 share them; v1's pane keeps its look.
- **Earlier and later.**
  - Two small round icon buttons, up and down chevrons, beside the title (M89 moved them to the top line, left of the close button) (`aria-label` "Earlier event" / "Later event"). They step through the canvas's rows in order, including the `maybe` rows inside a period.
  - Each is disabled at its end.
  - Stepping scrolls the canvas to the row and keeps it selected.
- **Web pane.**
  - Opens when `open=` is set.
  - A close button drops `open=`.
  - The pane is on the right of the canvas, below the toolbar, the full height of the canvas area; its text scrolls inside it.
- **Resizing the pane.**
  - A vertical bar between the canvas and the pane (`role="separator"`, `aria-orientation="vertical"`, `aria-label` "Resize the event pane", focusable) can be dragged with the pointer.
  - With the bar focused, the left and right arrow keys move it 24px.
  - The pane keeps at least 240px.
  - The canvas narrows to 520px and then scrolls sideways.
  - The starting width is the current pane's `clamp(300px, 28vw, 360px)`. The width is kept while the page is open; it is not saved.
- **Phone tray.**
  - Under 720px, `open=` shows the shared `Sheet` (M69) as a bottom tray with the same content and the arrows.
  - The handle, a tap outside it, or Escape closes it and drops `open=`.
  - The page behind does not scroll (`lockScroll`).
- **Address.** `open=` and `as=` as on v1. Back and forward move through opened events only if the page used `push`; keep v1's choice (`replaceState`) unless it reads badly, and record the choice in the PR.
- Strings in `strings.weavesV2`.

**Out of scope:** reading the whole event inside the pane; saving the pane width; anything on v1 beyond sharing the pane's parts.

**Unit tests:**
- Clicking a row opens the pane with title, date, period, people, opening lines and passage count.
- The arrows step to the earlier and later rows and are disabled at the ends.
- "Read this event" points at reader v2 with the right life.
- The close button drops `open=`.
- Separator: pointer drags and arrow keys change the pane width, held at 240px minimum, and the canvas keeps 520px and scrolls sideways.
- On a phone width the tray opens instead of the pane, and closes from the handle, outside and Escape.
- v1's pane renders as before.

**Acceptance criteria**
- [ ] On a 1280px window an opened event shows in a pane that can be dragged wider and narrower within its limits, by pointer and by keyboard.
- [ ] On a 375px phone an opened event slides up in the tray, and closes as described.
- [ ] The arrows move through the events in canvas order on both.
