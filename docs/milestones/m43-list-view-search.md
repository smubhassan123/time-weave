# M43 — List view and search (W10, M12, W11, M13)

[← M42](m42-person-page-undated.md) · [All milestones](README.md) · [M44 →](m44-sharing-editions.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4–5 | M38, M26 |

**Summary:** Accessible list view and search across names and story text, with highlighting (W10, M12, W11, M13).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the weave as an accessible table with the same timing text; search across name forms, accents, and Arabic script, and across rich text through the derived normalized copies and mention aliases, with results grouped into lives, events, places, and paths, each with a next step (§11.2). Snippets highlight matches, and opening a result highlights the same matches in the article (cleared with Esc) (§10.10).

**Unit tests:** the table matches the canvas data; "siddiq" finds a body that names Abu Bakr only in Arabic script; "Ali" highlights "ʿAlī"; the name normaliser maps "Abū Bakr", "Abu Bakr", "al-Ṣiddīq", and "أبو بكر" to the same person; result grouping and ranking.

**Acceptance criteria**
- [ ] **First private milestone:** with M32–M43, the author can see and read the curated history correctly.
