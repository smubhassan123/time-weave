# M14 — Exact arithmetic and strict weights

[← M13](m13-acceptance-fixtures.md) · [All milestones](README.md) · [M15 →](m15-rule-compiler.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M2 |

**Summary:** Fractions that never round, and weights that keep strict "before" exact.

**Scope:** `BigInt` rationals (parse, add, negate, compare, format); weights as a value plus a count of strict steps, compared lexicographically (§5.10).

**Unit tests:** property tests for arithmetic laws; a zero-sum cycle with a strict edge is negative; parsing rejects `NaN`, `Infinity`, and empty strings.

**Acceptance criteria**
- [ ] No floating-point arithmetic in the engine (lint rule from M2).
