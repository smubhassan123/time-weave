# M19 — Explanations, rule checker, and duration ranges

[← M18](m18-engine-queries.md) · [All milestones](README.md) · [M20 →](m20-workspace-edit-service.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M17 |

**Summary:** "Why" chains for bounds and contradictions, an assignment checker, duration ranges, and a browser build.

**Scope:** derivation chains for each finite bound, naming built-in rules (§8.6); conflict chains; a feasible-assignment checker; possible extent and definite core (§10.4) and their range serialization; a browser bundle of the engine for live checking (M29).

**Unit tests:** "ʿAlī was born before Badr" cites the participation and the built-in rule; conflict rules solved alone are inconsistent; the checker rejects a midpoint assignment for `0 <= X < Y <= 1`; every §10.4 extent/core case.

**Acceptance criteria**
- [ ] Phase 1 exit gate met; explanations reference rule-version ids, not text.
