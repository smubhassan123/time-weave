# M67 — Search: best match, dates, and why it matched

[← M66](m66-reading-page-parts.md) · [All milestones](README.md) · [M68 →](m68-reader-details.md)

| Module | Plan phase | Depends on |
|---|---|---|
| shared (editor), server, public UI | 5 | M43 |

**Summary:** The result that best matches the words comes first whatever its kind, with its dates and the name it matched.

From the reader-screen review (item 11, Mubashir, 2026-12-06). "badr" lists 13 people whose summaries mention Badr before the Battle of Badr event, because groups are shown in a fixed order (Lives, Events, …) and ranking happens only inside a group.

**Scope**
- `rankSearchDocuments` (`src/shared/editor/search-rank.ts`) returns each result's match level (label, name word-start, name, text); `SearchResponse` carries it.
- The page shows a "Best match" row first: the highest level across all groups (label and name matches only, never a text match). Groups follow, and a group whose best is a text match moves after groups with name matches.
- Dates on every result (a life's years, an event's words) and the matched name part ("Matched his title al-Ṣiddīq"): closes FU-144's first part.

**Unit tests:** "badr" puts the Battle of Badr event first; a text-only match is never the best match; levels are in the response; dates render.

**Acceptance criteria**
- [ ] Searching "badr" shows "Battle of Badr" as the first result.
