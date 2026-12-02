# M32 — Public read API

[← M31](m31-path-editor.md) · [All milestones](README.md) · [M33 →](m33-cross-section-api.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public API | 4 | M22, M26 |

**Summary:** Anonymous, release-pinned API for lives, events by perspective, participants, weave data, order, unplaced.

**Scope:** `GET /releases/current`, entity pages, a life's contents (chapters and events in time order or the author's telling), `/events/{id}?perspective={entityId}` (that entity's participations with narratives first, the shared content, the first page of other participants with roles and headlines) and `/events/{id}/participants?cursor=…` for further pages (§9.5), rich text served as cached published HTML, comparison/weave data for a viewport carrying headlines but never narratives, order, and unplaced groups (§9.5). Release pinning, release-bound cursors, and release-keyed cache headers. Only released data; no session needed.

**Unit tests:** a shared event is one payload with every participation; reading as a participant returns their part first; participant lists page by `(editorial_order, entity_id)` with headlines only; a 300-participant event loads no narrative except the perspective entity's; adding a life leaves other bounds unchanged; fully unbounded events appear only as unplaced; cursor tampering is rejected; no `displayDate` in timing.

**Acceptance criteria**
- [ ] Every route works anonymously and reads only released data.
