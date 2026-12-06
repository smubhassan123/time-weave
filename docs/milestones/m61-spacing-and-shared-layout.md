# M61 — Spacing scale, people rows, dialogs, and error pages

[← M60](m60-dates-names-app-name.md) · [All milestones](README.md) · [M62 →](m62-life-cards-and-all-lives.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI (shell, shared components) | 5 | M34, M37 |

**Summary:** A spacing scale applied across the reader pages, people lists that read as rows, a dialog that fits the screen, and site-styled 404 and error pages.

From the reader-screen review (items 2, 7, 13 and 14, and the spacing pass, Mubashir, 2026-12-06).

**Scope**
- **Spacing scale:** the CSS uses about 20 ad hoc values (2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 32 px). Add tokens `--space-1` to `--space-8` (4, 8, 12, 16, 24, 32, 48, 64 px) in `globals.css` and move every public module onto them: 8–12 inside a control or row, 16–24 between items in a card, 32 between blocks in a section, 48 between page sections (W1's 52 px rhythm), 64 above the footer. Remove the gaps that show today: the empty space under the home intro when there is no Continue reading, the doubled divider where an empty section was, the tall gap above "Chapters" on the person page, the event page's stacked boxes, and the weave controls (M63 replaces those). Phones use the step below each.
- **People rows:** one full-width row per person in "Others at …", "Everyone at …" and the Everyone-in-this-event page, as in W8: glyph, name · role, the part headline under it, a short "Read as" text link (no pronoun data, so no him or her) and "+ Weave in" on the right. No two-column grid. Names never wrap word by word.
- **Display settings and Share:** two dialogs as in W12, one shared dialog shell, and a Share button beside the settings button (none on a page nobody else can open). Height capped at the viewport with inner scrolling, a dimmed backdrop, and Share's "Whoever opens it sees" summary.
- **404 and error pages:** `not-found.tsx` and `error.tsx` (and `global-error.tsx`) in the site's style, with the header, a short message, and links to Home, All lives and Search. Today the framework default shows.
- **Empty sections:** a section with nothing in it and its divider are left out.

**Decisions:** public CSS means every `*.module.css` under `src/client/components` (not `rich-text-editor/`) and `src/app/(public)`. A spacing property (`margin*`, `padding*`, `gap`, `inset*`) takes `0`, `auto`, a token, a `calc()` or `clamp()` of them, or a raw `1px`/`2px`. Phones step down through `--space-block`, `--space-section` and `--space-footer`. On the Everyone-in-this-event page each row keeps its checkbox, which is its "weave in" (picked lives weave together); the "+ Weave in" link is on the rows under an article.

**Unit tests:** the token file has the scale; no public module CSS uses a raw px spacing value outside the scale (a lint-style test over `*.module.css`); people rows render one per person with both actions; not-found renders the links.

**Acceptance criteria**
- [ ] A long name with an honorific in "Everyone at …" stays on one or two lines at 1280 px.
- [ ] A bad link shows the Siyar 404 page.
- [ ] Display settings fit an 800 px tall window.
