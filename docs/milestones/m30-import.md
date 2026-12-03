# M30 — JSON/CSV import (W13)

[← M29](m29-workspace-screen.md) · [All milestones](README.md) · [M31 →](m31-path-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M29 |

**Summary:** JSON/CSV import as drafts, with Markdown and [[Name]] mentions.

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** `POST /author/imports` and the import panel; files mirror the API schemas; records land as drafts; stable ids and slugs update rather than duplicate; a summary such as "296 people added as drafts · 3 rows need fixing" (§7.8). Rich-text columns accept Markdown, converted to schema JSON; `[[Name]]` becomes a mention when exactly one entity matches, otherwise stays plain text and is flagged (§7.10).

**Format reference:** [`docs/import-format.md`](../import-format.md). The starter dataset is `data/starter-dataset.json`.

**Unit tests:** valid files import; Markdown converts to schema JSON; `[[ʿAlī]]` becomes a mention and an ambiguous `[[Abū Sufyān]]` is flagged; invalid rows report row-level errors without partial writes; re-importing the same file changes nothing; an updated file creates new versions.

**Acceptance criteria**
- [ ] Phase 3 exit gate: the starter dataset (§11.8) can be imported, checked, and published.
