# M68 — Reader details: How dates work, hadith index

[← M67](m67-search-best-match.md) · [All milestones](README.md) · [M69 →](m69-phone-sheets.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M48, M55 |

**Summary:** The small items left from the reader-screen review.

From the reader-screen review (item 18 and part of 17, Mubashir, 2026-12-06).

**Scope**
- **How dates work:** each paragraph gets the mark it explains as a small inline drawing (known day, known month or year, sometime between, after or before, span, uncertain span, undated, the reading line), as on the Main board.
- **Hadith:** a breadcrumb on collection pages and a `/r/{n}/hadith` index with counts, linked from the Qurʾān page (closes FU-202).

**Unit tests:** every mark on the page comes from the same component the weave uses; the index lists collections with ready passages only.

**Acceptance criteria**
- [ ] How dates work shows each mark beside its explanation.
