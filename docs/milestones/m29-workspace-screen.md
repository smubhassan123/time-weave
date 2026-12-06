# M29 — Workspace screen: checking, readiness, and publishing (W13)

[← M28](m28-participant-parts.md) · [All milestones](README.md) · [M30 →](m30-import.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M22, M28 |

**Summary:** Live checking, the attention list, draft/ready, publishing, and release history (W13).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** the check runs on the server after each save, with the answer of every save (except "Mark all ready" and the import, which the workspace screen follows with a refresh that brings its own check; §7.2 says the browser; the person decided on 2026-12-03 to keep it on the server, because it is the same `planRelease` as a publish and so can never disagree with it; see the README's decisions). The workspace shows "Needs attention before publishing" (rule clashes linked to their rules, including built-in rules; ready rules pointing at drafts; mentions or links to drafts; images missing a caption or classification; plain names that look like mentions; unresolved `[[Name]]` text from imports; pending dates that don't block), "Changed since release N", draft/ready toggles, the publish panel with notes and a full check, and release history. Saving is never blocked.

**Unit tests:** each attention item type renders with a working link; the publish button shows "fix N issues first" while blockers exist; release history order.

**Acceptance criteria**
- [ ] The author can resolve a seeded contradiction and publish.
