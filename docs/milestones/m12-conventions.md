# M12 — Islamic history conventions

[← M11](m11-calendar-envelopes.md) · [All milestones](README.md) · [M13 →](m13-acceptance-fixtures.md)

| Module | Plan phase | Depends on |
|---|---|---|
| conventions | 0, 3 | M8 |

**Summary:** The Islamic history conventions: name parts, roles and their implied rules, honorifics, eras, imagery policy.

**Goal:** the conventions as configuration and data (§11); nothing here reaches the engine.

**Scope:** entity types and lifespan endpoint names; the name schema (ism, nasab, kunya, laqab, nisba, Arabic script, transliteration, English form) with a validator; the starter role vocabulary with role properties; honorific keys and display forms; starter eras; the imagery policy; the page looks of an event (added in M28); default display calendars (AH/CE) and lunar ages; the `CONVENTIONS_VERSION` constant that every release records ([ADR 0002](../adr/0002-database-schema.md#custom-roles-and-the-conventions-version)).

**Unit tests:** the name validator accepts the Abu Bakr example and rejects malformed payloads; every role declares a property; a new role without a property is rejected; the starter roles match the seed rows in the migrations (the test reads the SQL files as text); honorifics never appear inside stored names.

**Acceptance criteria**
- [ ] The engine has no import from `src/shared/conventions` (lint boundary).
