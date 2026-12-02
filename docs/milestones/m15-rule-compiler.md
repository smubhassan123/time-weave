# M15 — Rule compiler and group discovery

[← M14](m14-exact-arithmetic.md) · [All milestones](README.md) · [M16 →](m16-reference-solver.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M8, M11, M14 |

**Summary:** Turns rules, lifespans, and role-implied rules into constraints and groups connected events.

**Scope:** compile every rule kind into strict-aware edges; built-in named rules for momentary equality, duration positivity, lifespans (with ongoing entities having no end point), implied participation rules that can be switched off per participation (§2.4), and elapsed-year envelopes; grouping over all event-to-event constraints excluding the origin (§8.3).

**Unit tests:** table tests per §5.8 row; each role property produces exactly its §2.4 constraints; disabled implied rules produce none; containment alone joins a group; two unrelated dated events stay in separate groups; built-in rules carry distinct ids.

**Acceptance criteria**
- [ ] Every M8 rule kind compiles or is rejected with a typed error.
