# M38 — Weave canvas: threads and marks (W3, M5, Main)

[← M37](m37-event-perspectives.md) · [All milestones](README.md) · [M39 →](m39-weave-canvas-interaction.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M32, M34 |

**Summary:** The top-to-bottom weave canvas with threads and every uncertainty mark (W3, M5, Main).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the free canvas with time running top to bottom on web and mobile; one thread per life in its pigment; every mark from the `Main` board (known day, month or year, sometime-between, after or before, span, uncertain span, frayed life ends, continues, shared moment with a gilt stitch, period wash, undated, approximate, date being worked out); threads drift together at shared events; AH/CE time labels from the calendar module.

**Unit tests:** a pure mark model maps every resolved timing state to its design mark; all threads share one time scale; uncertain dots stretch across their whole window and never show a midpoint; shared events produce one stitch joining every participant thread.

**Acceptance criteria**
- [ ] Every mark on the `Main` board renders from real engine output.
