# M3 — Supabase project and local stack

[← M2](m02-repo-scaffold.md) · [All milestones](README.md) · [M4 →](m04-vercel-setup.md)

| Module | Plan phase | Depends on |
|---|---|---|
| database | 2 | M2 |

**Summary:** Hosted and local Supabase, sign-ups off, optional multi-factor sign-in for the author, and the attachments bucket.

**Scope**
- Create the hosted Supabase project; `supabase init`, commit `config.toml`, link it. Record region and project ref in the README, never keys.
- Auth: email sign-in on, public sign-ups off (`auth.enable_signup = false`; the email provider itself stays enabled so the author can sign in), anonymous sign-ins off, TOTP multi-factor enabled but optional (§13.4; password-only authoring since [ADR 0006](../adr/0006-password-only-authoring.md)). Settings follow [ADR 0004](../adr/0004-access-model.md).
- Extensions: `pgcrypto` and `pg_trgm` (trigram search indexes, from M5). `btree_gist` and `unaccent` are not needed ([ADR 0002](../adr/0002-database-schema.md)).
- Private storage bucket `attachments`.
- `.env.example` with the Supabase URL, anon key, and service-role key; a Zod env-config module.

**Unit tests:** env-config fails fast with a clear message for a missing or malformed variable.

**Acceptance criteria**
- [ ] `supabase start` and `supabase db reset` work from a fresh clone; the first migration is applied to the hosted project.
- [ ] Sign-ups are rejected; the bucket is private; no secret is committed.
