# M20 — Workspace edit service, revisions, undo, and archiving

[← M19](m19-explanations-checker.md) · [All milestones](README.md) · [M21 →](m21-release-builder.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server | 2 | M7, M8 |

**Summary:** Saving edits as versions (even with contradictions), undo, drafts, and archiving with redirects.

**Scope:** save a batch of edits as immutable versions plus one `workspace_edits` record; rule replacement leaves one active version; undo as a new revision; readiness flags; archiving checks participations, paths, and rules, never cascades, and sets redirects (§7.3, §7.4, §7.7). Saving is never blocked by contradictions.

**Unit tests** (in-memory repository fakes): a contradictory edit still saves; replacement deactivates the old version; undo restores prior content as a new revision; archiving an event used by a rule is refused with a list; a duplicate archive sets a redirect.

**Acceptance criteria**
- [ ] The service never touches releases.
