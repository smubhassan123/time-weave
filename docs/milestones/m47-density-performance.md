# M47 — Density and performance

[← M46](m46-attachments-cleanup.md) · [All milestones](README.md) · [M48 →](m48-launch-readiness.md)

| Module | Plan phase | Depends on |
|---|---|---|
| cross-cutting | 6 | M41 |

**Summary:** Benchmarks, dense weaves, optional "one possible arrangement", and layout stability (four PRs).

Four PRs, each unit-tested:

- **M47a Benchmarks and budgets:** datasets at the §8.4 planning sizes, including one dominant large group and an event with 300+ participants (Badr).
- **M47b Dense weaves:** canvas virtualization, label packing, and aggregation labeled "events that could fall in this period".
- **M47c One possible arrangement (optional):** validated joint witness only; omitted if not ready (§8.7).
- **M47d Layout stability:** reading line, open event, and scroll position preserved by event id across releases.

**Acceptance criteria**
- [ ] Measured targets hold; dense views state omitted detail.
