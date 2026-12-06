# M62 — Life rows on home and All lives

[← M61](m61-spacing-and-shared-layout.md) · [All milestones](README.md) · [M63 →](m63-weaves-playground.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M35, M42, M60 |

**Summary:** Smaller initials with the name beside them, short summaries, and an All lives page you can filter.

From the reader-screen review (items 8 and 9, and the avatar request, Mubashir, 2026-12-06). Overlaps fix #8 of the performance review ("Load more and search on /lives"): only one thread builds it.

**Scope**
- **Life card:** the initial circle drops from 50 to 32 px and sits beside the name on the same line (home and All lives), with the Arabic name and years under the name, then the summary clamped to two lines (three on the featured card). A card never grows past its summary's clamp.
- **All lives:** compact rows like the phone home list, under the People / Empires / Tribes tabs, with a filter box above them. The page already receives every life of the release in one cached read (no paging API exists, and none is needed at this size), so the filter runs in the browser over names, aliases and Arabic, with the same normalizer as search (`normalizeSearchText`). Show the first 60 rows and reveal more as the reader scrolls; while filtering, show every match.
- The HTML gets smaller because rows carry less markup than cards (today 584 KB).

**Unit tests:** the filter matches transliteration without accents and Arabic script; tab plus filter combine; reveal-more adds rows; clamps applied by class.

**Acceptance criteria**
- [ ] Typing "siddiq" on All lives shows Abū Bakr al-Ṣiddīq in one keystroke's time.
- [ ] The home page shows the eight lives in less height than today.
