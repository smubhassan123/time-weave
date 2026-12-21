# ADR 0004: Access model

**Status:** Proposed (M1). Becomes Accepted when the author approves the PR. Amended 2026-12-02 by [ADR 0006](0006-password-only-authoring.md): a password session (`aal1`) is enough to edit, and TOTP is optional.

## Context

Siyar has one author who edits a private workspace, and anonymous readers who see only immutable, fully checked releases (plan §1.2, §4.1). The plan says the author needs multi-factor sign-in (§13.4; relaxed to password-only by [ADR 0006](0006-password-only-authoring.md)) and that author routes are unreachable without the author role. The M1 scope adds two rules: the database denies anonymous access to every table, and the service-role key exists only in server code and the local cleanup script. What the docs do not say is how the server reads released data (with the service role, or with a restricted role), and how the author's requests reach the database. The Supabase client also has to stay out of browser code (AGENTS.md, rule 4). This ADR settles all of it.

## Decision

### Who can do what

| Principal | How it connects | Database access |
|---|---|---|
| Anonymous reader | The public site, then the server | None, directly. The browser never talks to Supabase. The server reads released data for them (below). |
| The anon key | Anyone who finds it | **Nothing.** No grants and no policies. |
| The author | Signed in with email and password (`aal1`); a TOTP code (`aal2`) is optional and also accepted | Full access to authored content, through row-level security (`is_author()`). |
| Any other signed-in user | Cannot exist in MVP 1 (sign-ups are off) | Nothing. `is_author()` is false, so no policy matches. |
| The server | Next.js route handlers and server components in `src/server`, using the service-role key | Everything (it bypasses row-level security), so it is used only where listed below. |
| The cleanup script | `npm run cleanup`, run by the author with the service-role key from their own `.env` | Everything. Not deployed, never scheduled (M46). It also prunes old releases through `tw_prune_release` (M48a). |
| The backup scripts | `npm run backup` and `npm run restore:attachments`, run by the author on their own machine | `backup` reads the whole database (the connection string `SUPABASE_DB_URL`) and every Storage object (service-role key). `restore:attachments` writes Storage and refuses a URL that is not this machine. Not deployed, never scheduled (M48a). |

### In the database

1. **Row-level security is on for every table** in `public`, enabled in the migration that creates the table (M5, M6, and later P1 and P2).
2. **Anonymous gets no grants.** Each migration runs `revoke all on <table> from anon;`, and the first one also runs `alter default privileges in schema public revoke all on tables from anon;` (and for sequences and functions). A request with the anon key is therefore refused with a permission error, and with no policy it would also see nothing. Two independent layers deny it.
3. **No policy is ever written for `anon`.**
4. **One policy shape for the author:**

   ```sql
   alter table entities enable row level security;
   create policy author_all on entities
     for all to authenticated
     using ((select public.is_author())) with check ((select public.is_author()));
   ```

   The call is wrapped in `(select ...)` so that Postgres runs it once per query (an InitPlan) and not once per row. A bare `is_author()` in a policy looks up `authors` for every row it reads, which cost 263,000 lookups on `authors` between 2026-12-02 and 2026-12-06 for a database of under a thousand records. Migration `20261206230000_rls_initplan.sql` rewrote the policies written before this, and every new policy uses the wrapped form, in `using` and in `with check`, and also when the policy adds a row test (`(select public.is_author()) and not is_builtin`).

   Every authored and workspace table (M5 and M6) gets this policy, with these exceptions:

   | Table | Policy |
   |---|---|
   | `authors` | None. No one reads or writes it through the API. `is_author()` is `security definer` and reads it. |
   | `roles` | `select` for the author. `insert` and `update` only on rows with `is_builtin = false` (policy `with check`), and a trigger refuses any change to `key`, `timing_property`, or `is_builtin`. No `delete` policy: roles are archived, not deleted. |
   | `site_state` | `select` for the author. No `update` policy. Only `advance_site_state` (M22, `security definer`) changes it, and it calls `is_author()` first. |
   | `releases` | The author policy, except that `update` is revoked from `authenticated` and `service_role` (M22): a candidate is published only by `advance_site_state`, never by updating its row. Pruning (M48) is a `delete`, and the `on delete set null` of the parent link runs with owner rights. |
   | Reader tables (P2) | Denied to everyone until P2 writes their policies. P2's default is own-row policies for the reader, and none for any other role. |
   | `exports` (P1) | The author only. Public downloads go through the server. |

5. **Append-only and immutable rows are enforced by triggers** that also apply to the author and the service role ([ADR 0002](0002-database-schema.md)). Row-level security says who may write, and the triggers say what may change.
6. **Storage.** The `attachments` bucket is private. No policy exists on `storage.objects` for `anon` or `authenticated`, so only the service role reaches it. Readers get files through release-pinned routes served by the app (plan §13.1).
7. **Auth settings** (M3, in `supabase/config.toml` and on the hosted project): public sign-ups off, including the email provider's own switch. In `config.toml` that is `auth.enable_signup = false`, which also covers email. `auth.email.enabled` stays `true`: it turns the whole provider on or off, and turning it off would stop the author signing in with a password. (The CLI's older `auth.email.enable_signup` key means the same as `enabled` and is deprecated.) Anonymous sign-ins off. Email sign-in on. TOTP multi-factor stays enabled as an optional extra and is not required. The author's user is created once by the project owner, and then the `authors` row is inserted with `scripts/grant-author.sql` ([ADR 0002](0002-database-schema.md#access-and-roles)).
8. **`is_author()`** is true only for the one row in `authors`, and only for a signed-in session at `aal1` or `aal2` (through `tw_author_aal_ok()`). A password alone is enough; the database still refuses every other user and the anon key. (Until [ADR 0006](0006-password-only-authoring.md) the function required `aal2`.)

### How the author's requests work

- **Author routes** (`/author/*` and the author API) run with a Supabase client bound to the signed-in session: the anon key plus the user's access token from the session cookie, created by a factory in `src/server` using `@supabase/ssr`. Every query runs as the `authenticated` role, so row-level security applies and `is_author()` decides.
- Every author route also checks the session first, with one helper (`requireAuthor()` in `src/server`), and returns 401 or 403 before it does anything else (M23). The route guard gives a clear error, and the database is the backstop.
- Publishing is an author route too. It writes release and result rows as the author, under the same policies, and it calls `advance_site_state(release, operation, report)` as the author, which moves the pointer and finishes the operation in one transaction.
- **No Supabase client exists in the browser.** Sign-in (and the optional TOTP challenge) and sign-out are route handlers or server actions that call Supabase from `src/server` and set the session cookie. The anon key is never a `NEXT_PUBLIC_*` variable. M4's mention of "browser client factories" is dropped for this reason (AGENTS.md rule 4 and M7's acceptance criterion).
- Author file uploads and downloads go through author routes that check the author first and then use the service-role client for Storage, because the bucket has no policy for the author's session. An upload is three steps (M46): `POST /author/assets` records a pending asset and answers with a **signed upload URL** for its temporary key `tmp/{id}` (made with the service-role client; it is good for one object, so no policy for the author's session is needed and the bucket stays private); the browser sends the file straight to that URL, so it never passes through a route and Vercel's request body limit does not apply; and `POST /author/assets/{id}/verify` downloads what arrived, checks its size, its type (from its own first bytes, not the name the browser gave), and its SHA-256 against the one the browser declared, moves it to `assets/{id}`, and only then marks the asset verified. A file that fails is marked rejected and is never attachable. The author's own pages read a file through `GET /author/assets/{id}`, which only the author can call.

### How the server reads released data

**Decision: the public read API uses the service-role client, confined to read repositories in `src/server`, and every query is pinned to a published release.**

Why this and not the alternatives:

| Option | Verdict |
|---|---|
| **A. Service-role client in read repositories only** | **Chosen.** It works with the Supabase client the app already uses, adds no database objects, and keeps "anon gets no table access" literally true. Public responses are cached per release, so database traffic is low. The cost is that the service role bypasses row-level security, so a bug could leak a draft. The rules below exist to contain that. |
| B. A dedicated Postgres role for public reads, with grants on views | Needs a second connection path or custom-signed JWTs, because supabase-js speaks to PostgREST as a role inside a JWT. More moving parts for one author and one site. Revisit if the blast radius of A becomes a worry. |
| C. Anon policies limited to released rows | Breaks the rule that the database denies anonymous access to every table. Rejected. |
| D. `security definer` functions for every read | The same trust as A, plus one SQL function per read path to write, test by hand, and keep in step with the repositories. More surface for no extra isolation. |

The rules that make A safe:

1. **One factory.** The service-role client is created in exactly one file under `src/server` (which begins with `import 'server-only'`), and only repository files import it. Components, route handlers, and other server code call repositories, never the client.
2. **Release first.** A public repository function takes a `PublishedRelease`, a type that only `getPublishedRelease(number)` can produce. That function returns a release only when `published_at is not null`, and otherwise reports "not found". Public queries start from `release_items` of that release, or from `resolved_events` joined through `release_components`, so they can only reach pinned revisions. `/releases/current` reads `site_state`.
3. **Explicit columns.** Public repositories never use `select *`. From identity rows they may read only: `id`, `slug`, `entity_type`, `lifespan_event_id`, `owner_entity_id`, `archived_at`, and `redirect_to_*`, all needed to resolve old links (invariant 13, plan §7.7). They never read `readiness`, `workspace_edits`, `rich_text_working_copies`, the author's unpublished versions, or any table not named in a release. M32's unit tests, with a mocked client, assert the selected columns and that every query is filtered by release.
4. **No cookies, no sessions.** Public routes do not read cookies, headers, or auth, so they stay cacheable per release (AGENTS.md).

   **One exception, the author's preview (M70).** The release number `PREVIEW_RELEASE` (0, which no published release has) stands for the workspace as it stands, read through the reader's own pages so the author can see an edit before publishing it. It is reached only through `/author/preview/…`, which `next.config.ts` rewrites to `/r/preview/…` and `/api/r/preview/…`; the proxy answers 404 to those two paths when they are asked directly, so a public address never reaches it. Its repositories are built only for the signed-in author: a page redirects anyone else to sign-in (`requireAuthorPage`) and an API route answers 401 (`requireAuthor`), and the session-bound client (not the service role) reads the workspace, so row-level security applies. The preview reads two cookies that no other public route reads: the session, and the author's "include drafts" choice, which is sent only under `/author/preview`. Its answers are never in the data cache (`cachePerRelease` reads release 0 each time) and every response carries `Cache-Control: private, no-store`. The plan behind it is built in memory (`planRelease`, never written to the database) and kept per server instance for as long as the newest workspace edit is the same. Rules 2, 3, and 5 hold: it takes the same `PublishedRelease` type (made by `previewRelease()`, which never reaches a query), reads no column a release does not hold, and writes nothing.
5. **Read only.** Public repositories never write. Rate limiting (M48) keeps its counters outside the database.
6. **Files follow the same rule.** `GET /r/{release}/assets/{id}` serves a file only when `tw_released_asset(release, asset)` finds it: attached to an event revision the release pins, or inside the text of a pinned event or entity. The function is callable by `service_role` alone, so the rule "only what a release holds" is held in SQL, not only in the route. Any other asset id answers 404, whatever the id. Files are served with the type read from their bytes, `X-Content-Type-Options: nosniff`, and (for SVG) `Content-Security-Policy: sandbox`.

### The key

- The service-role key is `SUPABASE_SERVICE_ROLE_KEY`, a server-only variable listed in `.env.example` with no value. It is read in one place (the env-config module, M3) and used by the one factory above and by `scripts/`. It is never `NEXT_PUBLIC_*`, never logged, never committed, and set in Vercel for Production and Preview as a secret.
- The anon key is used only by the session-bound client in `src/server`. It is not a `NEXT_PUBLIC_*` variable either, because no browser code needs it. If it leaks, it still grants nothing.
- Preview deployments may use a separate Supabase project. They never share the production service-role key with anything outside Vercel's secret store.

### Reading needs no account

Readers never sign in in MVP 1. The public site, the public API, and every shared link work anonymously. Reader progress is a first-party cookie that the server does not read for public routes (M35). Reader accounts arrive in P2 on this same auth setup. A reader there is an authenticated user who is not in `authors`, so `is_author()` is false and the policies above keep them out of every authored table. P2 turns sign-ups on for readers only, and the author row remains the only one that satisfies `is_author()`.

### Rate limiting the public routes

Anonymous readers can ask for anything public, so `src/proxy.ts` limits how often one client may (M48a). It counts requests per client IP (the first hop of `X-Forwarded-For`) in a fixed one-minute window, and answers `429` with a `Retry-After` header beyond the limit (the shared error shape on `/api/…`, plain text on a page). Search costs the most per request, so it also counts against its own, smaller allowance. The author's routes and the build's static files are not counted; the sign-in has its own per-IP limit (5 a minute). Limits are `PUBLIC_RATE_LIMIT_PER_MINUTE` and `PUBLIC_SEARCH_RATE_LIMIT_PER_MINUTE` (defaults in [`docs/operations.md`](../operations.md#limits)).

The counters live in the memory of one server instance, with a bounded number of keys. They are **per instance and best-effort**: another instance, or a restart, starts from zero, so they stop a client that hammers one instance and cannot promise a global cap. A global cap is the platform's job, and `docs/operations.md` recommends the one Vercel WAF rate-limit rule the free plan allows. Nothing about the client is stored or logged: a refused request is logged as an aggregate line (route, scope, retry seconds) and never the IP.

### Hand checks

**Signing in as the author locally.** The local stack (`supabase start`) has the same auth settings as the hosted project. Create the author user once with the admin API (or the local Studio) using a password, then run `psql "$DB_URL" -v email=author@example.com -f scripts/grant-author.sql` to insert that user into `authors` (idempotent; see [`docs/development.md`](../development.md#one-time-author-setup)). Sign in with the password: that session is `aal1` and is enough to edit. TOTP is optional: if you enrol a factor with `POST /auth/v1/factors` and verify it, the session becomes `aal2` and works the same way.

There is no database test suite ([ADR 0005](0005-testing.md)). The PR for each migration (M3, M5, M6, M22) lists these checks and the SQL or requests used. Locally, with `supabase start`:

1. **Anon is refused.** For every table, `curl "$API_URL/rest/v1/<table>?select=*" -H "apikey: $ANON_KEY"` returns a permission error, and an insert and an update do too. Run a small loop over `information_schema.tables` so no table is missed.
2. **A signed-in non-author is refused.** Create a second user with the admin API (local only), sign in, and check that reads return nothing and writes are refused.
3. **The author at `aal1` succeeds.** Sign in with the password only and check that `is_author()` is true. Reads and writes work, and the append-only and immutability triggers still refuse updates and deletes.
4. **The author at `aal2` succeeds too** (optional). Enroll TOTP (`POST /auth/v1/factors`), challenge and verify with a code from `oathtool` or an authenticator app, and check the same.
5. **Sign-up is refused.** `POST /auth/v1/signup` fails.
6. **The bucket is private.** An anon request for an object fails, and so does a signed-in author's direct request. Only the service role succeeds.
7. **The key stays server-side.** After `next build`, a text search of `.next/static` finds neither key.

## Consequences

- M3 sets the auth configuration and creates the bucket. M4 provides a server-only Supabase client factory (session-bound and service-role) and no browser client, and its unit test checks that no `NEXT_PUBLIC_*` variable holds either key. M5 and M6 enable row-level security in each migration and list the hand checks above. M7's repositories take the clients from the factories and never create their own. M23 adds `requireAuthor()` (and `requireAuthorPage()` for pages, which redirects to the sign-in page), the one `authorRoute` wrapper that every author route goes through, and sign-in and sign-out as server actions over `signIn()` and `signOut()` in `src/server/auth`. A user who signs in but is not the author is signed out again at once, and gets the same message as a wrong password. M32 and M33 implement the release-first rules, and M46 uses the service-role key in the cleanup script.
- Because public reads use the service role, the guarantee that readers see only released data is held by the repositories and their tests, not by the database. This is the accepted trade-off of option A. The database still guarantees that the anon key reaches nothing and that only the author's signed-in session can write.
- The application and the database both check the author. A mistake in one is caught by the other.
- Documents changed by this ADR: M4 (no browser client).
