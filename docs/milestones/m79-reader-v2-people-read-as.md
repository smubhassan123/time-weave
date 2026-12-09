# M79 — Reader v2: People in this event, and Read as

[← M78](m78-reader-v2-in-this-life.md) · [All milestones](README.md) · [M80 →](m80-reader-v2-phone-share.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M77 |

**Summary:** Who took part, with avatars, in v2's side column, the full list in a sheet, and a "Read as" pill in the chips row that only offers lives with their own account.

**Design:** [`docs/design/reader-v2`](../design/reader-v2/README.md), board `Alt-TwoColumn.dc.html` (People in this event; the chips row).

**Scope**
- **People in this event** (side column, under the In this life card): the first `CAST_SHOWN` participants, each a row with an 18px `LifeGlyph` (never larger than the text), the name (link to that person's page, as v1's cast links), and the part played on the right, with a light rule between rows. Order as v1's cast. Lives that are not people (polities, groups) appear with their own avatar.
- **"All N people ›"** opens everyone in the shared `Sheet` (pop-up card on wide screens, bottom tray under 720px), with the list scrolling inside it, grouped by part as v1's "Everyone in this event" page does (reuse `cast-groups.ts` and the rows of `event-cast.tsx`; no second list component). The side column never grows with the number of people. Shown only when there are more people than the first rows.
- **Read as** (functionality change, v2 only): a small pill dropdown at the right end of the chips row, styled like the other pills (30px, paper, `--line` border). Its options are the life being read plus every other participant whose part has a headline or narrative (`partHasText`). No "Everyone", no "Someone else…". Hidden when no one but the life being read has text. Choosing one loads the v2 page with `as=` (works without script: a form with a submit fallback, or links in a menu, whichever the existing `readAsHref` pattern supports). The server's `readAs` list (`src/server/public/reading.ts`) gains what v2 needs to filter, without changing what v1 offers.
- An `as=` naming someone not offered still reads as them (old links keep working); `as=everyone` in a v2 address reads as the life being read.

**Out of scope:** Also alive then (gone in v2), any change to v1's Read as.

**Unit tests:** the offered list includes only lives with part text plus the life itself; the pill is hidden when that list has one entry; the side list shows the first rows and "All N people" with the right count; the sheet groups by part; avatars use `LifeGlyph` at 18px.

**Acceptance criteria**
- [ ] On an event where only the life being read has an account, no Read as shows; where another has one, it is listed and switching works.
- [ ] An event with 300 people keeps the side column short; the sheet lists them all and scrolls.
- [ ] Every person row shows the avatar for their kind of life.
