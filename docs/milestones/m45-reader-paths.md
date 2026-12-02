# M45 — Reading paths for readers

[← M44](m44-sharing-editions.md) · [All milestones](README.md) · [M46 →](m46-attachments-cleanup.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M31, M36 |

**Summary:** Reading paths for readers, with perspectives and progress.

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** reading a path through the same read-one-life view in "the author's telling" order, with each step in the perspective chosen in W15; progress and "continue reading" per path through the reader cookie.

**Unit tests:** a path step opens in its perspective; archived steps still resolve; path progress updates the cookie.

**Acceptance criteria**
- [ ] Phase 5 exit gate: a reader follows a path, leaves, and returns to the same event.
