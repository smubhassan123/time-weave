# M18 — Order, difference bounds, cross-section, and period membership

[← M17](m17-production-solver.md) · [All milestones](README.md) · [M19 →](m19-explanations-checker.md)

| Module | Plan phase | Depends on |
|---|---|---|
| timing | 1 | M17 |

**Summary:** Before/after/unknown, age ranges, who was alive at a moment, and period membership.

**Scope:** pairwise order (`before | after | same_time | unknown`); difference bounds; cross-section status and age at an event, instant, or span (§9.3); "possibly / definitely in a period" (§9.4).

**Unit tests:** Uḥud fixture statuses come from order, not windows; ages from difference bounds are tighter than subtracting windows; Ḥamzah's death falls inside Uḥud; burial after death raises no false contradiction; an event straddling the Meccan/Medinan boundary is "possibly in" both; ongoing entities use birth only.

**Acceptance criteria**
- [ ] All §14.1 cross-section and period rows pass.
