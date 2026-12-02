# M22 — Atomic publish, operations, and limits

[← M21](m21-release-builder.md) · [All milestones](README.md) · [M23 →](m23-author-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server | 2 | M21 |

**Summary:** Switches the live release in one step, tracks publish status, and enforces limits.

**Scope:** a SQL function that advances `site_state` only when it still equals the candidate's parent (§7.5 step 7); `operations` status for publish requests; configurable limits on group size and publish runtime, reported rather than truncated (§13.3); a cache-purge hook for release-independent routes.

**Unit tests:** the §7.6 state machine; a limit breach fails the operation with a resource reason, distinct from a contradiction; a crash leaves the current release in place.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] Two publishes from the same parent produce exactly one release.
- [ ] Readers never observe a mixed release.
