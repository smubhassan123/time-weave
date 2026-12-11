# M92 — Home page: new hero, plainer copy, aligned header and life cards

[← M91](m91-search-sheet-fixed-size.md) · [All milestones](README.md) · [M93 →](m93-weave-v2-date-range.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, shared (strings) | 5 | M34, M61, M62, M76 |

**Summary:** Feedback on the public home page (Mubashir, 2026-12-11, items 1–8). The hero says what "Siyar" means, the copy reads less like method notes, the header wordmark sits level with the logo, and the life cards line up.

All copy lives in `src/shared/strings/en.ts`; the exact wording below is agreed with the person, so use it as written.

**Scope**

1. **Hero title.** Replace "The early history of Islam, / through the lives that shaped it." with the title **Siyar سِيَر** (the Arabic with its vowel marks, through `ArabicText`), and under it the meaning line:
   > The plural of sīra (سِيرَة): biographies, lives, journeys.

   Keep the hero's serif heading style for "Siyar"; the Arabic sits on the same line, after it. The meaning line takes the old italic second line's place (smaller, faded ink), with سِيرَة through `ArabicText`. Strings: replace `home.headingLead` / `home.headingEmphasis` with e.g. `home.title`, `home.titleArabic`, and `home.meaning` (a template with `{arabic}` or split parts; no Arabic concatenated by hand into English sentences outside `ArabicText`).
2. **Intro.** Replace `home.intro` with:
   > Read the early history of Islam, curated from authentic sources.
3. **Lives heading.** `home.start.heading`: "Start with a life" → **"Start reading"**. Update the tests that look for the old heading.
4. **How Siyar works, step 3.** Title **"Jump to any moment"**, body:
   > Go to any year or period and see who was alive and what was happening.
5. **Footer.** `footer.disclaimer` becomes:
   > Dates and roles are the author's curation, and every event cites its sources. Where the sources are vague, Siyar shows the uncertainty.
6. **Header wordmark alignment.** In `site-header`, the "Siyar" text beside `SiyarMark` sits off-centre vertically (its line box is taller than the glyphs). Give `.name` `line-height: 1` (and remove any stray margin) so the text's visual centre lines up with the mark's centre, on web and on phones (21px). Check the same on any other place that renders the logo with the wordmark.
7. **Life cards** (`life-card.tsx` / `.module.css`, the wide-screen `.tile`):
   - Drop the Arabic name line under the English name (the `.arabic` span) from the card. The honorific after the name (e.g. رضي الله عنه, ﷺ) stays exactly as it is now. Readers who choose Arabic names in Display settings still get them through `LifeName`.
   - The avatar's height spans the name line plus the dates/events line under it (glyph size = name line height + gap + meta line height, about 44px at the tile sizes), and is vertically centred against that two-line block. Narrow-screen list rows and `compact` rows keep their 32px glyph.
   - Long names: the card grows wider to fit the name on one line instead of wrapping. Lay the home grid out so cards size to their content (for example flex-wrap with `flex: 1 1 auto` and a sensible min width, or grid `auto-fit` with content-based minimums), with the featured first card still wider. A name may only wrap when a single card would be wider than the row.
   - Heights line up: every card in a row is the same height, and the name line and the meta line sit at the same vertical positions across cards in that row (no card pushed down by a wrapped name). Cards without a summary keep the space where the summary would go so the row stays even.
   - Applies wherever the tile is used (home, life picker, Add a life); check each still looks right.
8. **Eyebrow.** Remove "Islamic history · the first collection" above the hero (`home.eyebrow` and its markup).

**Out of scope:** content and data fixes (summaries, lifespans, spellings): the person fixes those in the editor. No links on the How Siyar works steps, no hero artwork.

**Unit tests:**
- Home renders "Siyar", سِيَر, the meaning line with سِيرَة, the new intro, "Start reading", "Jump to any moment"; it no longer contains the eyebrow, "Start with a life", "Stop at any moment", "how old they were", or "instead of choosing a date".
- `LifeCard` (tile) renders the honorific and no separate Arabic name line.
- CSS scan: the header `.name` has `line-height: 1`; the tile glyph size is set from the two-line block, not 32px.

**Acceptance criteria**
- [ ] On the web home page, the hero reads "Siyar سِيَر" with the meaning line under it, the new intro, and no eyebrow.
- [ ] The header's "Siyar" is visually centred against the logo mark on web and a 375px phone.
- [ ] Life cards: no Arabic name line, honorific unchanged, avatar as tall as name + meta, long names on one line with a wider card, rows of even height with names and meta aligned.
- [ ] "Start reading", "Jump to any moment" with the new body, and the new footer line show on the live page.
