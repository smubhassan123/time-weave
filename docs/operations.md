# Operations runbook

How the author backs up Siyar, proves a backup restores, prunes old releases, limits abusive
traffic, and reads the numbers that say the site is healthy (plan §13.3, §13.1 to §13.4; [M48](milestones/m48-launch-readiness.md)).
Everything here is run by hand, on the author's own machine, with keys from their own `.env`. Nothing
is scheduled or deployed ([ADR 0004](adr/0004-access-model.md)). Deploying and the environment
variables are in [`deployment.md`](deployment.md).

| I want to… | Section |
| --- | --- |
| Take a backup | [Back up](#back-up) |
| Rehearse a restore, or recover from one | [Restore to a local stack](#restore-to-a-local-stack) |
| Prove a release survives a restore | [Check that a release reproduces](#check-that-a-release-reproduces) |
| Delete old releases | [Prune old releases](#prune-old-releases) |
| Stop one client from hammering the site | [Rate limiting](#rate-limiting) |
| See whether the site is healthy | [Monitoring](#monitoring) |
| Know what is limited, and what happens at the limit | [Limits](#limits) |

## Back up

**What a backup holds.** The authored content, every release and its solved results, the
`operations` log and the author's login (all in the database), and every object in the private
`attachments` bucket: uploaded files, drawings, and the graph of every solved result. Version rows are
never deleted, so a backup holds everything needed to rebuild any release.

**What it does not hold.** The hosted project's own settings (auth configuration, Storage policies and
bucket settings, API keys), Vercel's settings and environment variables, and Supabase's internal
schemas other than the login accounts. Those are recreated by the migrations and by
[`deployment.md`](deployment.md).

**One-time setup.** Put these in `.env.local` (or the environment). `.env` files are never committed.

| Variable | Where to find it |
| --- | --- |
| `SUPABASE_DB_URL` | Supabase dashboard, **Connect**, "Session pooler" connection string, with the database password filled in. (The direct connection is IPv6 only; the pooler works from any network.) |
| `SUPABASE_URL` | The project's URL |
| `SUPABASE_SERVICE_ROLE_KEY` | The project's service-role key |

You also need Docker running: the pinned Supabase CLI runs `pg_dump` in a container.

**Take a backup.**

```sh
npm run backup
```

It writes a new folder, `backups/<UTC time>/` (for example `backups/20261205T130640Z/`). `backups/` is
ignored by git and must stay that way: the folder holds every draft, and the author's password hash.

| File | Holds |
| --- | --- |
| `roles.sql` | Role settings (statement timeouts) |
| `schema.sql` | The structure of the app's tables, for reading or comparing. The migrations in `supabase/migrations` are what builds a database. |
| `data.sql` | The rows of the app's tables and of the login accounts (`public`, `auth`), as `COPY` statements. Storage's own tables are left out: they describe files a restored stack does not hold. |
| `attachments/…` | Every Storage object, under its bucket key (`assets/{id}`, `graphs/{hash}/…`, `tmp/{id}`) |
| `manifest.json` | When it was taken, which database files it holds, and how many objects and bytes it downloaded |

The script stops with a clear message if a dump fails or an object cannot be downloaded, so a backup
folder with a `manifest.json` is complete. It prints the database's host and never its password.

**When.** Before every `--apply` of the cleanup script, before a risky migration, and at least once a
month while the author is editing. **Where.** A backup that sits only on the machine it was taken on
is not a backup: copy the folder to somewhere else the author controls (an encrypted drive or private
storage). The `pg_dump` hints about circular foreign keys are expected; the restore below turns
triggers off while loading, as the dump asks.

## Restore to a local stack

A restore is rehearsed locally, never over the hosted project. Doing it once before launch is the
acceptance criterion of M48 ("a restored environment reproduces a pinned release"); doing it again
whenever the schema changes a lot keeps the runbook honest.

You need Docker, `psql`, and the repository at **the commit that was deployed when the backup was
taken** (`/api/health` reports it; Vercel's deployment list does too), because the data file matches
the migrations of that commit.

1. Start an empty stack. The CLI applies every migration and creates the `attachments` bucket.

   ```sh
   git checkout <the deployed commit> && npm ci
   npx supabase stop --no-backup      # only if a stack exists; this deletes its data
   npx supabase start
   ```

2. Point `.env.local` at the local stack (`npx supabase status -o env` prints `API_URL`,
   `ANON_KEY`, `SERVICE_ROLE_KEY` and `DB_URL`; use them as `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
   `SUPABASE_SERVICE_ROLE_KEY`, as in the README). The local database URL is
   `postgresql://postgres:postgres@127.0.0.1:54322/postgres`.

3. Load the database from the backup folder.

   ```sh
   DB=postgresql://postgres:postgres@127.0.0.1:54322/postgres
   BACKUP=backups/20261205T130640Z

   psql "$DB" -v ON_ERROR_STOP=1 -f "$BACKUP/roles.sql"
   # The migrations seed the built-in roles and the one site_state row; the backup has its own.
   psql "$DB" -v ON_ERROR_STOP=1 -c "set session_replication_role = replica; truncate table public.roles, public.site_state cascade"
   psql "$DB" --single-transaction -v ON_ERROR_STOP=1 -f "$BACKUP/data.sql"
   ```

   `data.sql` runs with triggers off (it sets `session_replication_role = replica` itself), which is
   what lets rows that point at each other load in any order. `--single-transaction` means a failure
   leaves nothing half loaded; if it fails, fix the cause and run step 1 again. `schema.sql` is not
   loaded: the migrations already built the structure. (It is the way to read or diff a backup
   without a stack.)

4. Upload the files. This refuses a `SUPABASE_URL` that is not this machine.

   ```sh
   npm run restore:attachments -- "$BACKUP"
   ```

5. Start the app (`npm run dev`), sign in as the author (the login accounts came back with the data),
   and [check that the pinned release reproduces](#check-that-a-release-reproduces).

Without step 4 the check fails with one `graph` finding per group ("cannot be read from Storage"):
the database alone is not a restore.

## Check that a release reproduces

A release is pinned by number: `/r/{n}/…` always shows the same thing (plan §9.1). The restore check
proves a database and Storage can still produce that exact release.

**Run it.** Author area, **Overview**, release list: press **Check it reproduces** beside the release
number. The same answer is `GET /author/releases/{number}/verify` (an author's session is required).
It reads only what the release pins, so it does not change anything and can be run on the live site.

**What it does.** It reads the pinned versions of every entity, event, participation and rule, and
recompiles and re-solves them with the engine this build has. For every group of connected events it
compares:

- the input hash with the stored result the release links to (the key a result is reused by);
- the stored windows of every event (start, end, possible extent, definite core) with the recomputed ones;
- the stored graph in Storage with the recomputed one;
- every file the release holds (attached to a pinned event, or in a pinned text) with the database's
  record of it and the object in Storage.

**What it answers.** `{ release, groups, reproduced, mismatches, missingAssets }`. `reproduced` is true
only when `mismatches` and `missingAssets` are both empty. A difference is an answer, never a server
error. Only a check that cannot run at all (the release does not exist, or the database or Storage
does not answer) fails, as an ordinary error.

| Finding | Meaning | What to do |
| --- | --- | --- |
| `unreadable` | A pinned version no longer reads (an unknown kind or role property) | The data is damaged or the code is older than the data: use the commit that was deployed. |
| `engine` | The compiler or solver itself crashed on the pinned input | A bug, not a data problem. Report it with the release number. |
| `engine_version` | The release was built by other versions of the normalizer, compiler or solver than this build runs | Check out the commit that built the release. A different engine may legitimately solve differently. |
| `result_missing`, `result_unlinked`, `result_unexpected` | The release has no stored result for a recomputed group, a result is not linked, or it links a result no group produces | The `release_components` rows or `component_results` did not restore. Redo the restore. |
| `bounds` | A stored window differs from the recomputed one | Rows changed after the release, or the restore was partial. |
| `graph` | A stored graph is missing from Storage or differs | `npm run restore:attachments` was not run, or the backup lacks the object. |
| missing file | An asset has no record, is not verified, or has no object in Storage | As `graph`: restore the attachments. |

It does not compare the stored explanations or the bytes of a file (see FU-163). Restore rehearsal
evidence for the launch review: the backup's `manifest.json`, the release number checked, and the
check's answer.

## Prune old releases

Releases are kept for the current one, every release of the last 24 months, and in any case the 20
most recent ([ADR 0001](adr/0001-stack.md), "Release retention"). Pruning is the cleanup script's
second job, and like the first it is a dry run unless told otherwise.

```sh
npm run backup                                          # first, always
npm run cleanup -- --prune-releases                     # lists what it would prune
npm run cleanup -- --prune-releases --apply             # prunes it (and deletes stale uploads)
npm run cleanup -- --prune-releases --keep-months 12 --keep-recent 10
```

- It never selects the live release or any release published inside the window, or any of the most
  recent ones. A candidate that was never published (a build in flight, or a failed one) is
  selected only once it is older than the window.
- `--keep-months` and `--keep-recent` only apply with `--prune-releases`.
- Each release is deleted in its own transaction (`tw_prune_release`). The database refuses the live
  release even if the script were wrong. A release that fails is reported and kept; the others go on.
- Its items, links to results and search documents go with it. The `operations` rows stay, with their
  reports, and no longer name it. Version rows and component results stay (the results are shared by
  later releases and are reused by the next publish).
- An address `/r/{n}/…` of a pruned release redirects to the latest release with a notice. The pages
  never ask the read API for a release other than their own, so the API's answer for a pruned release
  (404) is only seen by a page that was already open.
- A verified file nothing refers to any more is **not** pruned in MVP 1 (decided in M48a, ADR 0002
  "Attachments"). The cleanup script removes only unverified uploads.

To get back a pruned release, restore a backup taken before the prune: pruning is the one thing
here that deletes data.

## Rate limiting

**In the app.** `src/proxy.ts` counts requests to public pages and the public API per client IP in a
fixed one-minute window ([ADR 0004](adr/0004-access-model.md), "Rate limiting the public routes"), and
answers `429` with `Retry-After`, in the app's error shape on `/api/…` (code `rate_limited`) and in
plain text on a page. Search also counts against a smaller allowance. `/author`, `/_next` and static files
are never counted (the sign-in has its own limit, below). See [Limits](#limits) for the numbers.

**Per instance and best-effort.** The counters live in the memory of one server instance and hold a
bounded number of addresses, so a restart or another instance starts from zero, and the proxy sees the
request only if it reaches the app (a response the CDN serves from cache may never reach it). They
stop a client hammering one instance; they are not a global cap and not protection against a determined
attacker. Do not raise them to "fix" a complaint without reading the `rate_limited` lines first.

**The sign-in limit.** `signInAction` allows 5 attempts per minute per client IP
(`SIGN_IN_ATTEMPTS_PER_MINUTE` in `src/server/auth/sign-in.ts`) and sends the rest back with "Too many
sign-in attempts". Supabase Auth's own limit sees the server's address, not the client's, so without
this one client could guess passwords, or use up that shared limit and lock the author out. It is per
instance too, so the firewall rule below is the global backstop.

**Vercel firewall (Hobby plan).** The free plan allows one WAF rate-limit rule, and it guards sign-in,
the one place a bot can do harm. In the Vercel project: **Firewall**, **Configure**, **New Rule**:

| Setting | Value |
| --- | --- |
| Name | `Sign-in limit` |
| Condition 1 | Request Path, **Equals**, `/author/sign-in` |
| Condition 2 (AND) | Method, **Equals**, `POST` |
| Then | **Rate Limit**, **Fixed window**, 60 seconds, 5 requests, keyed on **IP address**, action **Deny** |

Public reading is covered by the managed rulesets instead (free on every plan): **Bot Protection** on
**Challenge** (non-browser clients that pretend to be browsers get a challenge; verified crawlers such
as Googlebot pass), and **AI Bots** on **Deny** (the owner's choice, 2026-12-06; `src/app/robots.ts`
asks the same of crawlers that read it). During an attack, turn on **Attack Mode** for 1, 6 or 24 hours.
Review and publish each change; the firewall page shows each rule's hits.

## Monitoring

The metrics of plan §13.3 are aggregate and server-side. There is no analytics service, no
third-party script and no cookie beyond the reader's own progress cookie (ADR 0001). The app writes
kinds of line to standard output, which Vercel keeps in the runtime logs (project, **Logs**; search
for `"metric":"public_read"`, `"metric":"rate_limited"` or `"metric":"author_save"`). A line holds numbers, route names with
ids replaced (`/api/r/:n/events/:id`) and flags, and never an address or a name.

| Metric (plan §13.3) | Where to read it |
| --- | --- |
| Solver latency | The `solveMs` field of a publish operation's `report` (`operations` table, shown in the release list's history). It is the time the solver itself ran. |
| Normalization failures | The `warnings` of a publish report with `code: "normalization_pending"`: each is a timing rule whose date is pending normalization and adds no bound. Also the attention list of the Overview. |
| Consistency failures (contradictions at publish) | An `operations` row with `status = 'blocked'` and `failure_reason = 'contradiction'`; its report holds the conflict chains. A validation stop is `failure_reason = 'validation'`. |
| An engine crash or a limit, apart from a user error | `status = 'failed'` with `failure_reason = 'processing_error'` (crash) or `'resource_limit'` (a limit, naming the number). Never recorded as a contradiction. |
| Largest group, total points and edges | `largestGroupPoints`, `largestGroupEdges`, `totalPoints`, `totalEdges`, `groups` in the publish report |
| Manifest cost | `durationMs` of the publish report (the whole publish, manifest included), with `reusedResults` and `newResults` showing how much was solved afresh. `timings` of the report (M74) splits it by stage in milliseconds (`stages`: `manifest`, `derive`, `check`, `compile`, `solve`, `write`, `advance`) and says how many repository reads the plan made (`requests`) and how many rows they returned (`rows`). |
| Author check, save and publish timings (M74) | One line per run: `{"metric":"author_check"` (or `author_save`, `author_publish`)`,"totalMs":812.4,"signInMs":18.1,"manifestMs":390.2,"deriveMs":41.7,"checkMs":9.3,"compileMs":12.8,"solveMs":3.1,"requests":31,"rows":4620}`. A save adds `saveMs` and the flags `checked` (a save with the check), `bounds` (a save that also answered the open event's dates) and `order` (one that also answered how its order was worked out); a publish adds `writeMs` and `advanceMs`. `requests` counts repository reads (one read of more than a thousand rows is paged into several requests), `rows` the rows they returned. Vercel keeps logs for an hour, so a publish also keeps its numbers in its report. |
| Publication retries | `operations` rows with `failure_reason = 'stale_parent'` (another publish moved the live release first) |
| Query latency | The `public_read` line `{"metric":"public_read","route":"/api/r/:n/events/:id","status":200,"ms":41}` for every public API route; page rendering time is in Vercel's own function metrics (project, **Observability**) |
| Cache hit rate | Vercel's CDN: every response carries `x-vercel-cache` (`HIT`, `MISS`, `STALE`, `PRERENDER`), and the project's **Observability** page shows the cache split by route. The app builds nothing of its own. |
| Rendered marks | **Not collected.** Marks are drawn in the reader's browser (`src/client/components/weave`), and the server computes no count of them. Counting them would need a script that reports from the reader's browser, which ADR 0001 rules out. The size that matters to the cost is `totalPoints` of the publish report. |
| Requests turned away | The `rate_limited` line `{"metric":"rate_limited","route":"/api/r/:n/search","scope":"search","retryAfterSeconds":23}`; the WAF rule's hits are in the Firewall page |
| Is it up | `GET /api/health` answers `200` with `"status":"ok"` ([`deployment.md`](deployment.md)) |

Read the `operations` rows in the Supabase dashboard (table editor, `operations`, newest first), or
`select status, failure_reason, report from operations order by started_at desc limit 20;` in the SQL editor.

## Limits

Every configurable limit, where it is set, and how reaching it is reported. Nothing is cut short
silently: a limit is reported, or the thing is refused before it is done. (Environment variables are
set in Vercel, project settings, and are read on first use; a value that is not a positive whole
number makes `/api/health` answer `503`.)

| Limit | Default | Set with | When it is reached |
| --- | --- | --- | --- |
| Points in one group of connected events (publish) | 20000 | `PUBLISH_MAX_GROUP_POINTS` | The publish fails with `failure_reason = 'resource_limit'`; the message and report name the group's size and the limit. Nothing is published. |
| Publish runtime | 60000 ms | `PUBLISH_MAX_RUNTIME_MS` (keep it under the platform's request limit; the publish route allows 120 s) | The same: `resource_limit`, naming the time and the limit. It is checked between stages, so one solve is not interrupted (the group-size limit keeps one short). |
| Public requests per minute per IP | 300 | `PUBLIC_RATE_LIMIT_PER_MINUTE` | `429`, code `rate_limited`, with `Retry-After` in seconds; a `rate_limited` metric line |
| Search requests per minute per IP (also counted in the line above) | 60 | `PUBLIC_SEARCH_RATE_LIMIT_PER_MINUTE` | As above |
| Vercel WAF rule | 600 per minute per IP | The Vercel dashboard | Vercel's own `429` before the request reaches the app |
| Size of an import file | 2,000,000 characters (about 2 MB) | `IMPORT_LIMITS.maxTextLength`, `src/shared/model/author-import.ts` | The import panel says "That file is larger than 2 MB. Split it into smaller files." Nothing is imported. |
| Records in an import | 5,000 | `IMPORT_LIMITS.maxRecords` | The import's report gives a file error with the count and the maximum. Nothing is imported. The import route allows 60 s. |
| Size of an upload | 25 MiB | `MAX_UPLOAD_BYTES`, `src/shared/model/assets.ts` | The upload is refused ("That file is larger than 25 MB."). Supabase Storage's own limit (`file_size_limit`, 50 MiB locally; the project's Storage settings when hosted) sits above it. |
| Drawing strokes, and points in a stroke | 500 and 2000 | `MAX_STROKES`, `MAX_POINTS_PER_STROKE` | The drawing tool stops accepting more strokes or points |
| Lives in a weave or comparison | 20 | `MAX_SELECTED_ENTITIES`, `src/shared/model/public-api.ts` | The page says "The weave takes 20 lives at most."; the API answers `400` `invalid_request`; extra ids in an address are dropped |
| Length of a search text | 200 characters | `MAX_SEARCH_LENGTH` | The API answers `400` `invalid_request` |
| Length of the participants filter | 100 characters | `MAX_PARTICIPANT_QUERY` | `400` `invalid_request` |
| Search documents ranked per query | 300 | `SEARCH_FETCH_LIMIT`, `src/server/repo/public-content.ts` | Not reported: a word that more documents contain ranks only the first 300 by label (FU-144) |
| Rows in "Changed since release N" | 100 | `MAX_CHANGES`, `src/server/author/changes.ts` | The rest are counted ("and N more") |
| Places and read marks the reader's cookie keeps | 10 and 200 | `PROGRESS_LIMIT`, `READ_MARKS_LIMIT`, `src/shared/model/reader-cookie.ts` | The oldest are dropped |

The compiled values in a table that names a source file are constants: change them in the code, in a
pull request. Only the variables are configuration.
