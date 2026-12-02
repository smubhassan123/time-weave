# ADR 0006: Password-only authoring, granting the author, and the database starting with the app

**Status:** Accepted (owner decision, 2026-12-02). Supersedes the `aal2` rule in [ADR 0004](0004-access-model.md) (point 8 and the author row of the table). Everything else in ADR 0004 stands.

## Context

[ADR 0004](0004-access-model.md) made `is_author()` require a TOTP session (`aal2`), following plan §13.4. The owner decided that the author's password alone is enough to edit. Two related gaps came up at the same time: the author's account does not exist yet and there is no repeatable way to grant author rights once it does, and the app depended on a database that a person had to start and migrate by hand.

## Decision

### 1. A password session (`aal1`) is enough to edit

- Migration `20261202163000_password_only_authoring.sql` replaces only `tw_author_aal_ok()`, the single switch ADR 0004 left for this. It now accepts `aal1` or `aal2`. `is_author()` is unchanged: it is true only for the one row in `authors`, for a signed-in session.
- The database still refuses the anon key, every signed-in user who is not the author, and a session with no `aal` claim.
- TOTP stays enabled in `supabase/config.toml` and on the hosted project as an optional extra. Nothing requires it, and an `aal2` session works the same as an `aal1` one. To require it again, a later migration replaces `tw_author_aal_ok()` with an `aal2` test.
- Cost: a stolen or guessed password is now enough to edit. The password policy (12 characters, mixed classes) and sign-ups being off stay as the protection, and the owner accepted the trade-off.
- Documents changed: ADR 0001, 0002, 0004, 0005; AGENTS.md; the README; milestones M3, M5, M23, M49 and the milestones README; `supabase/checks/m06_hand_checks.sql` (the author at `aal1` now succeeds; a non-author at `aal1` and anon are still refused).

### 2. Granting author rights by email

`scripts/grant-author.sql` takes a psql variable (`psql "$DB_URL" -v email=author@example.com -f scripts/grant-author.sql`) and inserts that auth user into `authors`. It is idempotent: it does nothing if that user is already the author, and it raises a clear error if no user has the email (case-insensitive) or if a different user is already the author. The user is created first (Dashboard or admin API) and the app never creates it. The SQL editor on the hosted project runs the same file with the variable replaced by hand. No real address is stored in the repository.

### 3. The database starts with the app

"Database dependency initializes along with the main server" is read as: starting the app brings up or connects to its database with no separate manual step, and reports clearly when the database is not ready.

- **Local.** `npm run dev` runs `predev` (`scripts/ensure-local-db.mjs`) first. It runs `supabase start` if the stack is down, then `supabase migration up` to apply pending migrations on a stack that was already up. It skips when `SKIP_LOCAL_DB=1` or when `SUPABASE_URL` points at a hosted project, and it only warns (never fails) when Docker or the CLI is missing. The decision logic lives in `scripts/local-db-policy.mjs` and is unit-tested.
- **Every server start (local and Vercel).** `src/instrumentation.ts` runs `register()` on the Node.js runtime, but not during `next build`. It calls `src/server/startup/database-ready.ts`, which validates the environment with `serverEnv()` (a bad environment throws, so the server fails fast with the existing message) and makes one round trip with a service-role client (a one-row read of `site_state`, with a five-second timeout). It logs one line: ready, not reachable, or schema missing, each with the fix. A database failure is logged and never thrown, so a transient outage does not stop a Vercel cold start.
- **Hosted.** `.github/workflows/db-migrate.yml` runs `supabase link` and `supabase db push` on pushes to `main` that change `supabase/migrations/**`, and on demand. It needs the repository secrets `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD`, and skips with a notice until they exist. Until the secrets exist, a new migration is applied to the hosted project through the Supabase connector and recorded in `supabase_migrations.schema_migrations` under its file version, so the workflow's `db push` later sees it as applied.
- **Module boundaries.** `src/instrumentation.ts` is classified as app code by `eslint-rules/module-boundaries.mjs` (AGENTS.md section 2), so it may import `src/server` and `src/shared` and nothing from `scripts/`.

## Consequences

- The database policy is one `create or replace` away from requiring TOTP again, and the TOTP settings need no change either way.
- A fresh clone needs Docker, `npm ci`, `.env.local`, and then only `npm run dev`; adding a migration needs no extra command.
- The start-up check is a log line, not a gate: requests that need a down database still fail with their own errors.
- The service-role client in the start-up module is created locally because it only reads one row. When the shared service-role factory exists in `src/server`, the module should take its client from it.
