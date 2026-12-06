# M59 — Reading order and contents

[← M58](m58-markdown-event-import.md) · [All milestones](README.md) · [M60 →](m60-dates-names-app-name.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, public UI | 5 | M36, M18 |

**Summary:** "Read this life" starts at the start of the life, and the contents list reads as chapters, not as alternating fragments.

From the reader-screen review (item 1 and 19, Mubashir, 2026-12-06). Release 1 shows the problem: "Read this life" for the Prophet ﷺ opens on "Marriages to Ṣafiyyah and Umm Ḥabībah" as event 1 of 119, and his birth is 4th.

**Cause:** `compareInTime` (`src/server/public/extent.ts`) sorts by the earliest possible date and breaks ties by event id, a random UUID. Every event bounded only by the life ("570–630 CE") ties at 570 and lands at the start in random order. The contents rail groups consecutive rows, so it alternates "Not placed in a chapter / The Meccan period / Not placed…".

**Scope**
- Time order: earliest possible date, then latest possible date, then the engine's known before/after order (the stored graphs `getContents` already loads to find chapters), then the order the events were created (`events.created_at`, which keeps an import's file order). Never the event id, except as the last tie-break between events created in the same instant.
- The plan's rules still hold: no midpoint is used, and an unknown order stays unknown in "Before or after?". This only fixes the sequence a reader pages through.
- Contents: group rows under their chapter (chapters in time order, each with its events), with "Not placed in a chapter" once, at the end of the chapters it falls between, instead of one heading per run.
- Open on the author's telling when the life has one (the telling switch stays).
- Phone contents panel scrolls to the current event when opened; its close button reads "Close".

**Cost:** the contents are cached per release (`read-life.ts`), so the new order is worked out once after a publish. The graph is already loaded on this path; the extra work is in-memory comparisons over one life's events. No new request on a page view.

**Unit tests:** events tied on the earliest date sort by the latest date; ties beyond that follow a rule-entailed before/after; then creation order; the id is never the deciding key when creation times differ; contents give one group per chapter; the phone panel's initial scroll targets the current row.

**Acceptance criteria**
- [ ] "Read this life" for the Prophet ﷺ in release 1 opens on an event from his birth or early life.
- [ ] The contents show each chapter heading once.

**Content (not code):** a telling for the Prophet's life in the book's order, made in the path editor or by import.
