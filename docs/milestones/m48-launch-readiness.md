# M48 — Launch readiness (MVP 1)

[← M47](m47-density-performance.md) · [All milestones](README.md) · [M49 →](m49-browser-flows.md)

| Module | Plan phase | Depends on |
|---|---|---|
| operations | 7 | M47 |

**Summary:** Backups and restore check, retention, monitoring, rate limits, and final reviews.

**Scope:** backup and restore runbook with a restore check of a pinned release; release retention, with old-release pruning added to the cleanup script (still run by hand); monitoring of §13.3 metrics; rate limiting on public routes; documented limits; accessibility, right-to-left, and honorific reviews.

**Split:** M48a is everything in the scope above except the accessibility, right-to-left, and honorific reviews, which are left for the launch review that follows it. The runbook, backup, pruning, rate limiting, monitoring and limits are in [`docs/operations.md`](../operations.md). **M48b (this PR)** is that launch review ([`docs/reviews/m48-launch-review.md`](../reviews/m48-launch-review.md)) and the launch pages the shell links to: `/how-dates-work`, `/sources-and-method`, `/weaves` (the live release's featured weaves, read from the home page's cached data), and `/privacy` (ADR 0001, "Analytics and privacy"), plus citations that link to the source listed on the same page (`#source-{id}`).

**Unit tests:** retention selection never prunes the current release or one inside the retention window; rate-limit helper. M48b: the renderer's citation links and the anchors on the sources lists; the static pages (one `h1`, a heading for each section, and the numbers they state held to the code); `/weaves`; page titles and the isolating of names in them.

**Acceptance criteria**
- [x] A restored environment reproduces a pinned release (M48a: [`docs/operations.md`](../operations.md), "Restore to a local stack" and "Check that a release reproduces").
- [x] Every link of the public shell leads to a page (M48b: `/weaves`, `/how-dates-work`, `/sources-and-method`, `/privacy`).
- [x] The privacy page states the analytics and cookie policy of ADR 0001 and only what the code does (M48b: [`src/app/(public)/privacy`](<../../src/app/(public)/privacy/page.tsx>)).
- [x] The accessibility, right-to-left and honorific reviews are written, with what they fixed and what is left as follow-ups (M48b: [`docs/reviews/m48-launch-review.md`](../reviews/m48-launch-review.md)).
