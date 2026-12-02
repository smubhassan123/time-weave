# M24 — Author workspace shell and person editor (W14)

[← M23](m23-author-api.md) · [All milestones](README.md) · [M25 →](m25-event-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M23, M12 |

**Summary:** The author workspace shell and the person/polity/group editor (W14).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** the author navigation from the designs (Overview, Entities, Events, Reading paths, Sources, Releases) with the consistency status and "Publish release" button in the header; the person/entity editor with name parts, Arabic script, honorific, image rules, birth and death rules, the ongoing flag, and duplicate warnings (§7.1).

**Unit tests:** form-to-payload mapping; name-part validation messages; duplicate suggestions by similar names.

**Acceptance criteria**
- [ ] The author can create and edit a person, polity, or group, including lifespan rules.
