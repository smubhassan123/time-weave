# M3 — Supabase project and local stack

[← M2](m02-repo-scaffold.md) · [All milestones](README.md) · [M4 →](m04-vercel-setup.md)

| Module | Plan phase | Depends on |
|---|---|---|
| database | 2 | M2 |

**Summary:** Hosted and local Supabase, sign-ups off, multi-factor sign-in for the author, and the attachments bucket.

**Scope**
- Create the hosted Supabase project; `supabase init`, commit `config.toml`, link it. Record region and project ref in the README, never keys.
- Auth: email sign-in on, public sign-ups off, TOTP multi-factor enabled (§13.4).
- Extensions: `btree_gist`, `pgcrypto`, `unaccent`, `pg_trgm` (search, M43).
- Private storage bucket `attachments`.
- `.env.example` with the Supabase URL, anon key, and service-role key; a Zod env-config module.

**Unit tests:** env-config fails fast with a clear message for a missing or malformed variable.

**Acceptance criteria**
- [ ] `supabase start` and `supabase db reset` work from a fresh clone; the first migration is applied to the hosted project.
- [ ] Sign-ups are rejected; the bucket is private; no secret is committed.
