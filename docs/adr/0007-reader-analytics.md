# ADR 0007: Cookieless reader analytics with PostHog

**Status:** Accepted (owner request, 2026-12-20; built in [M98](../milestones/m98-analytics-foundation.md) and [M99](../milestones/m99-reading-insights.md)). Supersedes the "Analytics and privacy" row of [ADR 0001](0001-stack.md) for readers. The author's pages stay untracked, and the reader cookie stays the only cookie readers get.

## Context

ADR 0001 shipped MVP 1 with no analytics, so "reading data is not needed for any feature". The owner now wants to know how the site is used, so they can improve it: daily and monthly visitors, the most read pages, the most opened weaves, and where readers drop out of a reading. The site has no accounts and no consent banner, and its privacy page promises no tracking cookies and no third-party scripts.

## Decision

1. **PostHog Cloud, in the region the owner picks** (EU or US; one project, the free plan, with a billing limit of $0 so nothing is ever charged and ingestion simply stops at the free allowance).
2. **Cookieless.** `posthog-js` runs with `cookieless_mode: 'always'`: nothing is written to cookies, `localStorage` or `sessionStorage`. PostHog counts a visitor by a server-side hash of the project, a salt that changes daily and is then deleted, the IP address and the browser's user agent. The hash cannot be reversed, and the IP is not stored. No `identify()`, no person profiles (`person_profiles: 'never'`).
3. **No session replay, no surveys, no heatmaps that need storage.** PostHog turns replay off in cookieless mode. Replay would need either a consent banner or per-tab memory storage (which breaks the visitor counts); it can be revisited later with its own ADR.
4. **Served from Siyar's own address.** The script and the events go through a path on Siyar's domain (`/_sy`, `next.config.ts` rewrites to PostHog's hosts), so ad blockers that block PostHog's domains do not hide most readers, and the browser makes no request to another company's domain.
5. **Readers only.** The script never loads on `/author/**` (including the author's preview under `/author/preview`), and never sends anything from those paths.
6. **What is sent:** page views (path, referrer's domain, screen size, browser and OS from the user agent) and named custom events about the content read ([M99](../milestones/m99-reading-insights.md)): ids and public names of lives, events, periods and paths, and search terms. Never the reader cookie, display settings' values beyond the names in M99, or anything typed except search terms.
7. **The privacy page says all of this first** (FU-179): what is measured, by whom, where the data is kept, for how long (PostHog free plan: one year), and that no cookie is set.

## Consequences

- Daily visitor counts are good. Weekly and monthly unique visitors are overcounted (the same reader is a new hash each day), so dashboards show "visitor-days" and "visits" for longer windows, and DAU averaged over the month, not a true MAU. Two readers behind one IP with the same browser count as one.
- No country map: PostHog skips GeoIP in cookieless mode.
- The proxy path must pass the reader's IP to PostHog (`X-Forwarded-For`), or every reader hashes to Vercel's address and the counts collapse. M98 checks this on production.
- Proxied requests count toward Vercel Hobby's Edge Requests and data transfer. Without replay they are small (a few batched requests per page), but `docs/operations.md` names the limits to watch.
- The site now depends on a third party for analytics only; if PostHog is down or blocked, reading is unaffected (the script loads after the page, and failures are ignored).
