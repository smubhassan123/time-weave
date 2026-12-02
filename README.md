# Time Weave

A reading app for historical lives with honest, uncertain dates, starting with Islamic history.

- [`AGENTS.md`](AGENTS.md): working rules for coding agents and contributors: how to read the docs, module layout, and import rules.
- [`time-weave-plan.md`](time-weave-plan.md): the product and technical plan (the source spec).
- [`docs/milestones`](docs/milestones/README.md): the plan broken into milestones, one PR each, with the architecture.
- [`docs/design`](docs/design/README.md): the locked screen designs.
- `docs/archive/`: superseded documents. Don't build from them.

## Development

Requires Node 22 (see `.nvmrc`) and npm.

```sh
npm ci            # install exactly the locked versions; also installs the Git pre-commit hook
npm run dev       # start the app at http://localhost:3000
npm run build     # production build
npm run start     # serve the production build
```

Run all four checks before every push (CI runs the same ones, with zero warnings allowed):

```sh
npm run format:check && npm run lint && npm run typecheck && npm run test
```

| Command                 | What it does                                               |
| ----------------------- | ---------------------------------------------------------- |
| `npm run format`        | Format everything with Prettier                            |
| `npm run format:check`  | Check formatting without changing files                    |
| `npm run lint`          | ESLint with `--max-warnings=0`                             |
| `npm run lint:fix`      | ESLint with autofix                                        |
| `npm run typecheck`     | TypeScript in strict mode, no emit                         |
| `npm run test`          | Vitest unit tests (including the lint fixture tests)       |
| `npm run test:coverage` | Vitest with a V8 coverage report                           |
| `npm run check:bundle`  | After a build, fail if a Supabase key is in `.next/static` |
| `npm run db:start`      | Start the local Supabase stack (needs Docker)              |
| `npm run db:stop`       | Stop the local Supabase stack                              |
| `npm run db:reset`      | Rebuild the local database from `supabase/migrations`      |
| `npm run db:types`      | Regenerate `src/shared/types/database.ts`                  |

The import boundaries and the date and arithmetic bans are lint rules: see `eslint.config.mjs`
and `eslint-rules/`. A pre-commit hook (Husky and lint-staged) formats and lints staged files.

Deployment (Vercel), environment variables, `GET /api/health`, and running against the local
Supabase stack are in [`docs/deployment.md`](docs/deployment.md).

## Database (Supabase)

Postgres, Auth, and Storage run on Supabase. The access model is in
[ADR 0004](docs/adr/0004-access-model.md) and the schema in [ADR 0002](docs/adr/0002-database-schema.md).

|                    |                                          |
| ------------------ | ---------------------------------------- |
| Hosted project ref | `lwwzlnnbntvktfxqrlcj`                   |
| Region             | `ap-south-1` (Mumbai)                    |
| API URL            | https://lwwzlnnbntvktfxqrlcj.supabase.co |

Keys are never committed. Everything under `supabase/` is plain files: `config.toml` (local stack and
auth settings) and `migrations/` (the only way the schema changes). Migrations run on the local stack
first and are never applied to the hosted database by hand.

### Run it locally

Requires Docker (running) and the pinned Supabase CLI, which `npm ci` installs (use it as `npx supabase`).

```sh
npm run db:start                    # start the stack and apply supabase/migrations
npx supabase status -o env          # prints API_URL, ANON_KEY, SERVICE_ROLE_KEY, ...
cp .env.example .env.local          # then fill in the three variables, mapped as below
npm run db:reset                    # rebuild the database from scratch (wipes local data)
npm run db:types                    # regenerate src/shared/types/database.ts after a migration
npm run db:stop
```

Map the status output to `.env.local`: `SUPABASE_URL` is `API_URL`, `SUPABASE_ANON_KEY` is `ANON_KEY`,
and `SUPABASE_SERVICE_ROLE_KEY` is `SERVICE_ROLE_KEY`. They are read by `src/server/env.ts`, which
fails fast and names any variable that is missing or malformed. None of them is `NEXT_PUBLIC_*`.
The local stack has no ports in common with `npm run dev` (Next.js uses 3000, Supabase 54321 to 54324).
Studio is at http://127.0.0.1:54323 and the test mailbox at http://127.0.0.1:54324.

### Link and push migrations to the hosted project

```sh
npx supabase login
npx supabase link --project-ref lwwzlnnbntvktfxqrlcj
npx supabase db push        # applies new files in supabase/migrations
```

The baseline migration is already applied on the hosted project (version `20261202140644`, recorded
in `supabase_migrations.schema_migrations`), so `db push` only sends newer files.

### Hosted auth settings

These must match `supabase/config.toml` (Dashboard, Authentication). `npx supabase config push` can
apply the file, but check the dashboard afterwards.

- **Email** sign-in on (provider enabled), so the author can sign in with a password.
- **Allow new users to sign up: off.** Public sign-ups are refused.
- **Allow anonymous sign-ins: off.**
- **Multi-factor, TOTP: enrolment and verification on.**
- **Minimum password length: 12**, and **password requirements: lowercase, uppercase, and digits**
  (`lower_upper_letters_digits`). The author is the only account that can edit.
- Site URL `http://localhost:3000` until the Vercel deployment URL is known ([`docs/deployment.md`](docs/deployment.md)).
- Storage has one private bucket, `attachments`, created by the first migration. It has no policies.

### One-time author setup

With sign-ups off, the project owner creates the author once (steps from
[ADR 0004, Hand checks](docs/adr/0004-access-model.md#hand-checks)):

1. Create the user (Dashboard, Authentication, Users, "Add user" with a password and "Auto Confirm",
   or the admin API with the service-role key).
2. Sign in once with the password and enrol a TOTP factor in an authenticator app
   (`POST /auth/v1/factors`, then challenge and verify). Until a factor is verified the session is
   `aal1`, and `is_author()` is false by design.
3. Insert that user's id into `authors` with SQL. The `authors` table arrives with M5, so do this
   step then, not now.
