# M44 — Sharing, editions, and old links (W12, M14)

[← M43](m43-list-view-search.md) · [All milestones](README.md) · [M45 →](m45-reader-paths.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M39 |

**Summary:** Share links that keep the view, edition pinning, and notices for old links (W12, M14).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** "Share this view" with a link that keeps lives, zoom, reading line, open event, and perspective; "keep this exact edition" (release pinning, §9.1, §9.6) with fallback and notice when an edition is retired; notices for old-edition links and merged or archived events; slug redirects. The "Download the data behind this view" section stays hidden until exports ship (P1).

**Unit tests:** URL state round-trip; unknown parameters ignored safely; slug redirect mapping; edition fallback; merged-event redirect notice.

**Acceptance criteria**
- [ ] Flow 8 from the designs works, apart from data download.

**Contract as built**
- **Share link** (`shareLink`, `src/shared/model/share-link.ts`): the page's address (path and query as written) with the notice parameters (`notice`, `moved`) removed, `dates` and `ages` set to the reader's choices, and a release path written `/latest/…` unless "Keep this exact edition" is checked. Anything else in the address comes along, so the reading line (M40) and the open event and perspective (M41) only have to write their parameters to it. "Share this view" lives in the display settings panel (`DisplaySettingsButton`) on every public page; the weave gives the "Whoever opens it sees" list (`weaveSummary`: its lives, and how much time is in view with the display choices), the other pages give none, and the author's preview has no share section (`shareable={false}`). "Download the data behind this view" is left out (P1).
- **`/latest/{page}?{query}`** (`src/app/(public)/latest/[[...rest]]/route.ts`) redirects (307, `no-store`) to `/r/{current}/{page}?{query}`. The path may only hold ids, slugs and page names.
- **`openLink`** (`src/app/(public)/r/[release]/open-link.ts`) is the first call of every `/r/{n}/…` page. It asks `resolveLink` (`src/server/public/links.ts`) where the address leads: a retired edition redirects to the latest with `notice=edition`; a slug redirects for good to its id; a merged item redirects to the one it was merged into with `moved=…`; an item retired alone gives `ArchivedLink` (a short page with a way on); an id no published release had is a 404. A life, event or reading path (M45) named in a page's path, the weave's and Compare's `entities`, and the weave's `cursor=event:` go through it; the event of a reading path and the weave's cursor are optional (an event a life no longer has still opens the life at its start). `noticeOf` turns the notice parameters back into `LinkNotice` (merges are read again from the data, so a made-up `moved` shows nothing) for `LinkNotices`.
- **Display choices in a link** are `displayOverridesSchema` (`dates`, `ages`; a value that is not allowed is left out) in `weaveQuerySchema` and `hrefs.comparison`; the init script applies them after the saved settings; the panel shows them as chosen and saves only what the reader chooses.
- **Reads** (`src/server/repo/public-links.ts`, no migration): `pinnedAmong`, `trail` (follows `redirect_to_*`, which reading paths do not have: one is retired alone; stops at a loop or ten hops, and says which item the release has) and `lastTitle`. From identity rows they read only `id`, `archived_at` and `redirect_to_*` (ADR 0004, rule 3).
- **Out of this milestone**: the reading line and the open event with their parameters and summary lines (M40 has added the reading line, M41 the open event; FU-88), the download section (P1), search (M43), pruning (M48).

