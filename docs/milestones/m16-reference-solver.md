# M16 — Reference solver

[← M15](m15-rule-compiler.md) · [All milestones](README.md) · [M17 →](m17-production-solver.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M15 |

**Summary:** A simple, trusted solver used as the oracle for everything faster.

**Scope:** strict-aware all-pairs closure per group; consistency over all points; endpoint windows and bound kinds; an incompatible rule set and no windows on inconsistency (§8.4 steps 1–2).

**Unit tests:** all engine fixtures from M13; property tests (order independence, monotonic narrowing, redundant-rule invariance); exhaustive enumeration as an oracle for small closed integer networks; hand-proven strict fixtures.

**Acceptance criteria**
- [ ] Undated cycles and same-day order pass; no windows after an inconsistency.
