# M98 — Analytics: cookieless PostHog page views, served from Siyar's own address

[← M97](m97-weave-v2-history-periods.md) · [All milestones](README.md) · [M99 →](m99-reading-insights.md)

| Module | Plan phase | Depends on |
|---|---|---|
| client, public UI, config, docs | 6 | M34, M48, PR #73 (security headers), [ADR 0007](../adr/0007-reader-analytics.md) |

**Summary:** Mubashir (2026-12-20) wants to see how Siyar is used: daily and monthly visitors, the most read pages, popular weaves, and where reading flows break. This milestone puts PostHog on the public pages, cookieless (no banner, no storage), through a path on Siyar's own domain so ad blockers don't hide readers, and never on the author's pages. It sends page views only; [M99](m99-reading-insights.md) adds the named events and the dashboard. With no key set, the app behaves exactly as today, so this can merge before the owner has a PostHog project.

**Today**
- No analytics. ADR 0001 and `/privacy` (`strings.privacy`, `src/shared/strings/en.ts`) say "No analytics, no third-party scripts"; `src/app/(public)/info-pages.test.tsx` holds the privacy text to the code.
- `next.config.ts` sends `securityHeaders` (no Content-Security-Policy, so no CSP change is needed; if a CSP is ever added, `script-src`/`connect-src` need only `'self'` thanks to the proxy) and the preview rewrites.
- `src/proxy.ts` rate-limits every path except `author` and `_next`.
- The public layout is `src/app/(public)/layout.tsx` (`PublicShell`); the author's preview is `/author/preview/**` rewritten onto the public routes, so it renders inside the public layout with an `/author/…` address in the browser.

**Scope**
1. **Package and module.** Add `posthog-js` (latest). All PostHog code lives in one client module, `src/client/analytics/` (`init`, `capture`, and the provider). Nothing else imports `posthog-js` (add it to the import rules in `eslint-rules/module-boundaries.mjs` and AGENTS.md §2, as `@supabase/*` is limited to server code).
2. **Config from the environment.**
   - `NEXT_PUBLIC_POSTHOG_KEY`: the project's public token (`phc_…`). Not set or blank → analytics is off: no script, no rewrite traffic, no errors.
   - `NEXT_PUBLIC_POSTHOG_REGION`: `eu` or `us` (default `eu`). Picks the rewrite hosts and `ui_host`.
   - Read and checked in one shared place (a tiny zod schema in `src/shared` or next to the client module); list both in `.env.example` with a comment, and in `docs/deployment.md`. An env change needs a redeploy (they are inlined at build).
3. **Reverse proxy.** In `next.config.ts` add, before the preview rewrites:
   - `/_sy/static/:path*` → `https://{region}-assets.i.posthog.com/static/:path*`
   - `/_sy/array/:path*` → `https://{region}-assets.i.posthog.com/array/:path*`
   - `/_sy/:path*` → `https://{region}.i.posthog.com/:path*`
   - `skipTrailingSlashRedirect: true` (PostHog's `/e/` and `/flags/` end in a slash; without it each event costs a 308).
   - Exclude `_sy` from `src/proxy.ts`'s matcher (`/((?!author|_next|_sy).*)`), so analytics batches never count against a reader's rate limit.
   - `robots.ts`: disallow `/_sy` for every crawler.
   - Only add the rewrites when the key is set, so an unconfigured deploy has no open relay.
   - **Client IP:** check that PostHog receives the reader's IP (Vercel external rewrites forward `X-Forwarded-For`). If not, switch to the proxy-file route (`posthog.com/docs/advanced/proxy/nextjs-middleware`) that sets `X-Forwarded-For` from `request.headers`. Record which in the PR.
4. **Init, readers only.**
   - Mount the analytics provider in `src/app/(public)/layout.tsx` only (never the root layout, never `/author`). It also returns early when `location.pathname` starts with `/author` (the preview), and a `before_send` drops any event whose `$current_url` path starts with `/author`.
   - `posthog.init(key, { api_host: '/_sy', ui_host: 'https://{region}.posthog.com', defaults: '<latest defaults date from the docs>', cookieless_mode: 'always', person_profiles: 'never', disable_session_recording: true, disable_surveys: true, autocapture: false, capture_pageview: 'history_change', capture_pageleave: true, capture_performance: false })`. `history_change` makes App Router navigations count as page views. Turn autocapture off: M99 sends named events, and clicks on text would otherwise send event titles and words in bulk.
   - Load lazily after the page is interactive (dynamic import inside an effect), so reading is never blocked; any failure is swallowed.
   - Don't capture in `next dev` or in Vitest unless `NEXT_PUBLIC_POSTHOG_KEY` is set locally.
   - Readers' `Do Not Track` / `Global Privacy Control`: respect them (`respect_dnt: true`), and say so on `/privacy`.
5. **Privacy page and ADR.**
   - Rewrite the "No analytics, no third-party scripts" section of `strings.privacy` as "What we measure": the site uses PostHog (named, with region) to count visits and see which pages, lives and weaves are read; no cookie or browser storage is used; a visitor is counted by a daily-changing hash of IP and browser that PostHog cannot reverse and does not keep the IP of; no recordings of the screen; events are kept for one year; Do Not Track / GPC are respected; the author's pages are never measured. Keep the rest (fonts, video, cookies section: still one cookie).
   - Update the `info-pages.test.tsx` checks so the page's words are held to the code (`cookieless_mode`, retention, the provider name).
   - `/privacy` changes in the same PR as the code (FU-179's rule).
6. **Docs.** `docs/operations.md` gets an "Analytics" section: where the data lives, the env vars, the $0 billing limit and what happens at the free allowance (PostHog stops ingesting until the month resets; the site is unaffected), and the Vercel Hobby limits the proxy counts against (Edge Requests and Fast Data Transfer; check the project's Usage page after the first week).

**Out of scope:** custom events, the dashboard (M99). Session replay, surveys, heatmaps, feature flags, `identify()` or anything that needs storage (ADR 0007). A consent banner. Excluding the author's own reading of public pages (PostHog can filter by IP later if needed). Server-side capture.

**Unit tests**
- The env schema: no key → off; blank key → off; `eu`/`us` region; anything else rejected with the variable named.
- `next.config` rewrites: with a key, the three `/_sy` rules come first in the right order with the region's hosts; without a key, none. `skipTrailingSlashRedirect` is on.
- `proxy.ts` matcher skips `/_sy/e/`; `robots.ts` disallows `/_sy`.
- The provider: does nothing on `/author/...`; `before_send` drops an `/author` URL and passes `/r/3/v2/lives/x/read`; init options include `cookieless_mode: 'always'`, `person_profiles: 'never'` and recording off.
- Privacy page tests: the new section's numbers and names match the code.

**Acceptance criteria**
- [ ] With no key set (today's production), pages and their network requests are unchanged; no `/_sy` request is made.
- [ ] After the owner sets the key and region and redeploys: opening the home page and a reading page sends requests only to `read-siyar.vercel.app/_sy/...` (no `posthog.com` request in the browser), and PostHog's **Activity** shows `$pageview` events within a minute.
- [ ] No cookie other than `tw_reader` and nothing in `localStorage`/`sessionStorage` from PostHog (browser dev tools, Application tab).
- [ ] Signed in as the author, browsing `/author/**` and the author's preview sends nothing.
- [ ] Two readers on different networks show as 2 unique visitors in Web analytics (the IP reaches PostHog).
- [ ] With uBlock Origin's default lists on, page views still arrive.
- [ ] `/privacy` describes exactly this.
