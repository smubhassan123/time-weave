# M4 — Vercel project, environments, and caching baseline

[← M3](m03-supabase-setup.md) · [All milestones](README.md) · [M5 →](m05-migration-authored-content.md)

| Module | Plan phase | Depends on |
|---|---|---|
| platform | — | M3 |

**Summary:** Vercel project with preview links per PR, environment variables, a health check, and release-keyed caching.

**Scope**
- Vercel project linked to the repo; `main` deploys to production; every PR gets a preview.
- Environment variables for Production and Preview; the service-role key is server-only.
- Server-only Supabase client factories (`@supabase/ssr`): one bound to the author's session, and one with the service-role key for public reads and Storage. No Supabase client in the browser ([ADR 0004](../adr/0004-access-model.md)).
- `GET /api/health` with app version and a DB round-trip status. The baseline has no tables until M5, so the probe lists Storage buckets with the service-role client; switch it to a head/count query on `authors` once M5 lands.
- A cache-header helper: release-keyed routes cache for a long time, `/releases/current` for a short time (§9.1).

**Unit tests:** health handler `ok`/`degraded` with a stubbed DB; cache helper output for release-keyed and current-release routes; no `NEXT_PUBLIC_*` variable holds the service-role key or the anon key.

**Acceptance criteria**
- [ ] A PR preview serves the placeholder page and `/api/health` reports `ok`.
