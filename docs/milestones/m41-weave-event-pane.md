# M41 — Event opened from the weave (W4, M6)

[← M40](m40-reading-line.md) · [All milestones](README.md) · [M42 →](m42-person-page-undated.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M37, M39 |

**Summary:** Opening an event from a thread, read as that person (W4, M6).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the right pane on web and a full sheet on mobile; an event opened from a person's dot reads as that person; Earlier and Later step through events without closing the pane.

**Unit tests:** opening from a thread sets the perspective; pane state is kept in the URL.

**Acceptance criteria**
- [ ] Opening Uḥud from ʿAlī's thread matches W4.
