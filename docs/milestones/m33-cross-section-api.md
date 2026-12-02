# M33 — Cross-section API

[← M32](m32-public-read-api.md) · [All milestones](README.md) · [M34 →](m34-design-system-shell.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public API | 4 | M18, M32 |

**Summary:** Who was alive, ages, roles, offices, and era at any moment.

**Scope:** `/r/{release}/cross-section?entities=…&at=event:{id}|date:{value}` returning status, age range, roles, office, residence, and era per life, plus the nearest events above and below when nothing is on the line (§9.3), cached per release.

**Unit tests:** the Uḥud fixture; date and span cursors; nearest-event lookup.

**Acceptance criteria**
- [ ] Responses match M18 results exactly.
