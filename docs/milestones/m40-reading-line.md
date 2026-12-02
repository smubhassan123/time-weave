# M40 — Reading line and life at a moment (W3, M5)

[← M39](m39-weave-canvas-interaction.md) · [All milestones](README.md) · [M41 →](m41-weave-event-pane.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M33, M39 |

**Summary:** The red reading line and the life-at-a-moment panel, with jump and step (W3, M5).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the fixed red reading line; dots crossing it light up; the panel showing who was alive, age ranges, offices, roles, and era in words; "nothing on the line" offers the nearest events above and below; "Earlier" and "Later" step one event at a time; "Jump" to a year such as "5 AH" or an event such as "Badr".

**Unit tests:** jump parsing for years in AH, CE, and BCE and for event names; panel text for every status; Earlier/Later order; an uncertain event crossing the line is shown as "possibly".

**Acceptance criteria**
- [ ] Flow 4 from the designs works on web and mobile.
