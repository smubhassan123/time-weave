# M87 — Weave v2: see one period

[← M86](m86-weave-v2-storyline-canvas.md) · [All milestones](README.md) · [M88 →](m88-weave-v2-event-pane-tray.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M86 |

**Summary:** A reader can pick a period and see only its events. Events dated for certain inside the period are woven as usual. Events whose date window only overlaps the period are listed apart under "Might fall in this period". Links move to the previous and next periods.

**Design:** [`docs/design/weave-v2`](../design/weave-v2/README.md), section "A period (1b)", with `img/period-web.png` and `img/period-phone.png`. In `directions.html` section 1b, the period buttons above the frames show it.

**Scope**
- **Address.** `?period={eventId}` (from the landing's cards, "See this period" on the web, the strip on a phone, or the search).
  - With no `entities=`, the threads are the period's busiest people (up to three, from M85's periods list).
  - With `entities=`, those lives.
  - A `period` id that is not a released period (an event that is not a period, or one the release does not have) is never a 404. With `entities=` it opens the whole weave of those lives, and with none it opens the landing, each with the notice "The period in this link is not in this edition, so it is left out." An unknown life still is a 404.
- **Read.**
  - The weave is read with the period's extent as its window. Reuse the `from` / `to` window `getPinnedWeave` already supports; don't add a second read.
  - Lifespan rows outside the window are left out, so threads fray in at the top.
  - The layout's period mode (M84) splits the rows into certain and `maybe`.
- **Header.** A wash band at the top of the canvas:
  - The period's name (Newsreader, 24px web, 19px phone).
  - "years · N events · M might fall here", with the last part only when M > 0. N is the number of woven rows drawn and M the number of "might fall" rows drawn, so the header matches the canvas and the "Might fall in this period (M)" heading. The years are the period's own words, left out when it has none.
  - A "Show all" link (a soft navigation) that drops `period=` and keeps the lives that are drawn (also the period's busiest people) and the display choices (`dates`, `ages`).
  - The period bands and labels of M86 are not drawn inside a period.
- **"Might fall in this period (M)".** Under a rule below the woven rows:
  - One row per `maybe` event, with dashed dots on its lives' columns and its date in words ("between 621–623").
  - Rows are buttons, like the others, and open the event (M88); the arrow keys go on from the last woven row into them.
- **Moving between periods.** "‹ {previous period}" and "{next period} ›" links at the bottom, by start order of the released periods (M97: of the top-level periods, or of a nested period's siblings inside its parent). Each is left out at its end. They keep `entities=` when the address named lives; a period opened with its busiest people moves on without them, so the next period opens with its own.
- **Phone.** Same order. The header band is under the toolbar and scrolls with the canvas.
- Strings in `strings.weavesV2`.

**Out of scope:** periods inside periods (a nested period shows as its own card and band only); choosing a period by dragging; anything on v1.

**Unit tests:**
- `?period=` with no lives uses the busiest people; with lives, uses those lives.
- An unknown period falls back with a notice.
- The header counts certain and `maybe` events correctly.
- "Show all" drops `period=` and keeps the lives.
- `maybe` rows render under the rule with dashed dots and window words.
- Previous and next links follow start order (M97: among top-level periods, or siblings in the same parent), and are left out at the ends.
- No period bands inside a period.

**Acceptance criteria**
- [ ] Picking the Medinan period from the landing shows its woven events, "Might fall in this period" for the windows that overlap it, and links to the Meccan period and the Caliphate, on the web and on a phone.
- [ ] "Show all" returns to the whole lives at the same lives.
