# M89 — Weave v2 polish: avatars on the lives, and the event pane's header

[← M88](m88-weave-v2-event-pane-tray.md) · [All milestones](README.md) · [M90 →](m90-weave-v2-rows-and-phone-columns.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (strings) | 5 | M76, M82, M88 |

**Summary:** Feedback on `/weaves/v2` (Mubashir, 2026-12-11, items 1–4). The lives in the toolbar show their avatars instead of a coloured dot. In the event pane, the earlier and later arrows move up beside the close button, the rubric reads "Selected event", and "Read this event" opens the reader in a new tab with an external-link icon.

**Scope**
- **Avatars on the lives (item 1).**
  - In weave v2's toolbar the life chips show the life's avatar (`LifeGlyph`, the same avatar the reader and the people lists use, including a chosen `avatar_key` from M82) in place of the coloured dot. The same in the phone toolbar and anywhere else v2 lists the lives of the weave (the "Add a life" rows already use `LifeCard`; keep them).
  - The thread's colour must still be findable: keep the column letter above each thread on the canvas as now. If the chip needs a colour cue to match the thread, use a thin ring or underline in the thread's colour, not a dot; record the choice in the PR.
  - `LifeChips` is shared with v1 (`weave/life-chips.tsx`). v1 keeps its dots: add an option (for example `avatar`) rather than changing v1.
  - The chip's data needs what `LifeGlyph` needs (kind/honorific/avatar key); add it to the chip lives the v2 page passes, read on the server with the rest.
- **One row of buttons in the pane header (item 2).**
  - The earlier and later arrows (`Earlier event` / `Later event`) move from beside the title to the top line, just left of the close button, so the three round buttons sit on one horizontal line, the same size and spacing, aligned with the rubric.
  - The title then takes the full width of the pane. Same layout in the phone tray.
- **"Selected event" (item 3).** The pane's and tray's rubric reads "Selected event" instead of "Open event" (`strings.weavesV2`).
- **Read this event in a new tab (item 4).**
  - "Read this event" opens the reader v2 address in a new tab (`target="_blank"`, `rel="noopener"`), so the weave stays as it is.
  - It carries a small external-link icon after the words (decorative, `aria-hidden`), and its accessible name says it opens in a new tab (for example a visually hidden "(opens in a new tab)" from strings).
  - Same in the pane and the tray.

**Out of scope:** v1's chips and pane; avatars on the canvas threads themselves.

**Unit tests:**
- v2 chips render a `LifeGlyph` for each life and no dot; v1 chips still render the dot.
- The pane header has rubric "Selected event", then earlier, later and close in that order in one container; the title is outside it.
- "Read this event" has `target="_blank"`, `rel` with `noopener`, the icon, and the new-tab words in its accessible name.
- The arrows still step and are disabled at the ends (existing tests keep passing).

**Acceptance criteria**
- [ ] On the web and on a phone, the lives in the weave v2 toolbar show their avatars.
- [ ] The pane's earlier, later and close buttons sit on one line at the top right.
- [ ] "Read this event" opens the event in a new tab and shows the external-link icon; the weave tab is unchanged.
