# M44 — Sharing, editions, and old links (W12, M14)

[← M43](m43-list-view-search.md) · [All milestones](README.md) · [M45 →](m45-reader-paths.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M39 |

**Summary:** Share links that keep the view, edition pinning, and notices for old links (W12, M14).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** "Share this view" with a link that keeps lives, zoom, reading line, open event, and perspective; "keep this exact edition" (release pinning, §9.1, §9.6) with fallback and notice when an edition is retired; notices for old-edition links and merged or archived events; slug redirects. The "Download the data behind this view" section stays hidden until exports ship (P1).

**Unit tests:** URL state round-trip; unknown parameters ignored safely; slug redirect mapping; edition fallback; merged-event redirect notice.

**Acceptance criteria**
- [ ] Flow 8 from the designs works, apart from data download.
