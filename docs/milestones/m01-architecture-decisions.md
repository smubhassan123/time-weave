# M1 — Architecture and database schema decisions (ADRs)

[All milestones](README.md) · [M2 →](m02-repo-scaffold.md)

| Module | Plan phase | Depends on |
|---|---|---|
| docs | 0 | — |

**Summary:** Write the decision records: stack, every table, date storage, access rules, testing policy, and defaults for the plan's open decisions.

**Goal:** settle the decisions everything else depends on before any code. Documentation-only PR.

**Scope**
- `docs/adr/0001-stack.md`: the decisions table above, and answers or defaults for every §17 open decision (Hijri variant and tolerance, transliteration scheme, honorific conventions, launch language English, release retention, analytics stance).
- `docs/adr/0002-database-schema.md`: every table from §6.4, §12.3 (reader tables, designed now and built in P2), and §13.1, with columns, types, keys, foreign keys, checks, and indexes from §6.7. Adds `authors (user_id)` for the single author and readiness columns (`ready | draft`) on entities, events, and reading paths (§7.4).
- `docs/adr/0003-coordinates-and-ranges.md`: seconds from a declared epoch as `numeric`, decimal strings in APIs, `numrange` with explicit inclusivity, `null` only for an unbounded side (§5.1, §5.11, §6.6).
- `docs/adr/0004-access-model.md`: the database denies anonymous access to every table. The public read API runs on the server and reads only released data. Author routes require the author role. The service-role key exists only in server code and the local cleanup script.
- `docs/adr/0005-testing.md`: the testing policy above.

**Unit tests:** none (no code).

**Acceptance criteria**
- [ ] Every row of §6.1 maps to a table, an object-storage prefix, browser memory, or a cookie.
- [ ] No column stores a guessed or display date.
- [ ] Every §17 open decision has a chosen default or is marked as blocking a named milestone.
- [ ] Approved by the author.
