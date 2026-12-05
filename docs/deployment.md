# Deployment

The app runs on Vercel and talks to Supabase from the server only ([ADR 0004](adr/0004-access-model.md)).
This page covers the Vercel project, its environment variables, and running the app locally.

## Vercel project

- The Vercel project is linked to the GitHub repository. Vercel detects Next.js on its own, so
  there is no `vercel.json`.
- **`main` deploys to Production.** Every pull request gets a **Preview** deployment with its own URL.
- A deployment is healthy when `GET /api/health` returns HTTP 200 and `"status": "ok"`.

## Environment variables

Set these in Vercel under Project Settings, Environment Variables, for **Production** and **Preview**
(mark the service-role key as sensitive). None of them is `NEXT_PUBLIC_*`: the browser never talks to
Supabase, so no key may reach client code.

| Variable                    | Value                                            | Secret |
| --------------------------- | ------------------------------------------------ | ------ |
| `SUPABASE_URL`              | `https://<project-ref>.supabase.co`              | no     |
| `SUPABASE_ANON_KEY`         | the project's anon (publishable) key             | no     |
| `SUPABASE_SERVICE_ROLE_KEY` | the project's service-role key (bypasses RLS)    | yes    |

Two optional variables set the publish limits (M22), as positive whole numbers: `PUBLISH_MAX_GROUP_POINTS`
(default 20000 points in one group of connected events) and `PUBLISH_MAX_RUNTIME_MS` (default 60000, and
it should stay under the platform's request time limit). A publish that reaches one fails with a
resource-limit reason that names the numbers; nothing is cut short.

Two more set the rate limit on public pages and the public API (M48a), per client IP per minute:
`PUBLIC_RATE_LIMIT_PER_MINUTE` (default 300) and `PUBLIC_SEARCH_RATE_LIMIT_PER_MINUTE` (default 60, for
search, on top of the first). Beyond either, a request gets `429` with `Retry-After`. The counters are
per server instance; add the one Vercel WAF rule in [`operations.md`](operations.md#rate-limiting) as
the global cap. Backups, restore, pruning and every limit are in that runbook too.

Preview deployments may point at a separate Supabase project. They must never share the production
service-role key with anything outside Vercel's secret store. Vercel also sets
`VERCEL_GIT_COMMIT_SHA`, which `/api/health` reports (shortened).

The variables are read on first use, not at import time, so `next build` succeeds without them. If
one is missing or malformed, `/api/health` answers `503` with `"status": "degraded"` and the app does
not crash. The response never names a value or an error.

## Health check

`GET /api/health` is never cached and never prerendered:

```json
{ "status": "ok", "version": "0.0.0", "commit": "0123456", "db": { "ok": true, "latencyMs": 24 } }
```

`status` is `degraded` (HTTP 503) when the database check fails, takes longer than 3 seconds, or the
environment is missing or invalid. `commit` is present only on Vercel. The database check is a
head-only query on `authors` with the service-role client.

## Caching

`src/server/helpers/cache-headers.ts` holds the `Cache-Control` values (plan section 9.1): a response
keyed by release ID is cached for a year and marked `immutable`, `/releases/current` is cached for 60
seconds at the CDN and always revalidated by browsers, and anything private or live is `no-store`.

## Run it locally

Requires Node 22 and Docker (for the local Supabase stack).

```sh
npm ci
npm run db:start                  # start the local Supabase stack
npx supabase status -o env        # API_URL, ANON_KEY, SERVICE_ROLE_KEY
cp .env.example .env.local        # fill in the three variables from the status output
npm run dev                       # http://localhost:3000
curl -i localhost:3000/api/health # 200 and "ok" when the stack is up
```

Without the stack or the variables the app still serves the placeholder page, and `/api/health`
reports `degraded`.

## Check that no key reaches the browser

ADR 0004, hand check 7. After a build, search `.next/static` for both key values and for the text
`service_role`. The script fails if it finds any, and never prints a key:

```sh
npm run build
SUPABASE_ANON_KEY=<anon key> SUPABASE_SERVICE_ROLE_KEY=<service-role key> npm run check:bundle
```

CI builds once with dummy values in the environment and then runs it, so a key inlined into the bundle would be found. A missing key is an error, so the search is never empty.
