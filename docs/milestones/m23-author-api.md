# M23 — Author sign-in and author API

[← M22](m22-atomic-publish.md) · [All milestones](README.md) · [M24 →](m24-author-shell-person-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M20–M22 |

**Summary:** Author sign-in (password; TOTP optional) and the author API routes.

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** author sign-in with a password (TOTP optional, [ADR 0006](../adr/0006-password-only-authoring.md)); an author guard on every `/author/*` route; `POST /author/edits`, `GET /author/check`, `POST /author/releases`, `GET /author/operations/{id}`, `GET /author/releases` (§9.5).

**Unit tests:** every author route rejects anonymous and non-author callers; request and response shapes match M8; an edit returns its check status.

**Acceptance criteria**
- [ ] On the preview deployment, only the author can reach author routes; there is no sign-up path.
