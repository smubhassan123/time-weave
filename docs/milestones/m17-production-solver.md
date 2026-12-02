# M17 — Production solver with potentials

[← M16](m16-reference-solver.md) · [All milestones](README.md) · [M18 →](m18-engine-queries.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M16 |

**Summary:** A fast solver with potentials, quick enough to check edits live.

**Scope:** consistency from a synthetic super-source reaching every point, yielding a feasible potential function; shortest paths from and to the origin for bounds; strict-aware reweighting; incremental potential updates for live checking (§8.4 steps 3–6).

**Unit tests:** equivalence with the reference solver on fixtures and random graphs, including one dominant large group; incremental results equal a full re-solve after random edit sequences.

**Acceptance criteria**
- [ ] Solves a synthetic 500-event, 50-entity dataset fast enough for live checking (budget set in this PR).
