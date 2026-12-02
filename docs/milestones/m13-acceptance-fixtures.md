# M13 — Acceptance fixtures

[← M12](m12-conventions.md) · [All milestones](README.md) · [M14 →](m14-exact-arithmetic.md)

| Module | Plan phase | Depends on |
|---|---|---|
| fixtures | 0 | M8–M12 |

**Summary:** The plan's worked examples and correctness table stored as data for every later test.

**Scope:** a new `src/shared/fixtures` module (it imports the model, conventions, and calendar; only `*.test.ts` files may import it) holding the §3 worked examples (the Hijra with three roles, Badr read from two perspectives with the opening single combats as a contained sub-event, Meccan and Medinan phases, the Uḥud cross-section) and every engine-level §14.1 row as data, each with expected bounds, order answers, and cross-section results.

**Unit tests:** every fixture validates against M8 schemas; a test fails if an engine-level §14.1 row has no fixture.

**Acceptance criteria**
- [ ] Phase 0 exit gate: every accepted input has an explicit meaning; every unsupported input has a pending behavior.
