# M48 — Launch readiness (MVP 1)

[← M47](m47-density-performance.md) · [All milestones](README.md) · [M49 →](m49-browser-flows.md)

| Module | Plan phase | Depends on |
|---|---|---|
| operations | 7 | M47 |

**Summary:** Backups and restore check, retention, monitoring, rate limits, and final reviews.

**Scope:** backup and restore runbook with a restore check of a pinned release; release retention, with old-release pruning added to the cleanup script (still run by hand); monitoring of §13.3 metrics; rate limiting on public routes; documented limits; accessibility, right-to-left, and honorific reviews.

**Unit tests:** retention selection never prunes the current release or one inside the retention window; rate-limit helper.

**Acceptance criteria**
- [ ] A restored environment reproduces a pinned release.
