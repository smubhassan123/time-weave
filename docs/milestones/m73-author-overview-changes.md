# M73 — Author overview: what the next release changes

[← M69](m69-phone-sheets.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, author UI | 4 | M29, PR #72 |

**Summary:** The workspace screen (`/author`, W13) counts only what the next publish would change, lists "Changed since release N" first, and lets the author filter "Needs attention before publishing" by kind of issue.

From Mubashir (2026-12-08): "i have 835 items that i published already but they always show up on the main dashboard as ready to publish. this causes confusion as to what i really changed since the last publish." Asked for: remove the overall number and count only edits made after the last release; move "Changed since release N" above "Needs attention before publishing"; add filters to "Needs attention" to sift through classes of issues instead of scrolling a long list.

**What was checked on production (2026-12-08):** the live release (release 1) holds all 835 ready items (302 entities, 149 events, 384 passages); 834 are pinned at their current revision and 1 entity has a newer one. So the items are in the release and the number is a counting problem: `loadOverviewFrom` (`src/server/author/overview.ts`) sets `ready` to every item whose readiness is `ready`, whether or not the release already holds it.

**Scope**
- **The "ready to publish" number** counts only the items a publish would add or update: ready items that are `new` or `changed` against the live release (the same comparison `changedSince` makes, over all items, not only the 100 it lists). Before the first release that is every ready item, as now. The overall count of ready items is no longer shown anywhere on the screen. The publish panel's "N ready items, all references found" line uses the same number and says "changes" (e.g. "1 change ready, all references found"); when it is 0 and nothing is `removed`, the line says there is nothing new to publish.
- **Order of the main column:** the counts, then "Changed since release N", then "Needs attention before publishing", then import.
- **Filters on "Needs attention":** a row of toggle buttons above the list, "All (N)" first and then one per kind present in the list with its count, in the list's own order (e.g. "Clash (2)", "Draft link (14)", "Plain name (40)"). Choosing one shows only that kind; "All" shows everything. Only kinds that have rows get a button; with one kind or none there is no filter row. The filter is client state only (no URL param, no server call). Blocking kinds keep the solid chip style and quiet kinds the dashed one, on the buttons too.

**Decisions:** Count from the change comparison already in `changes.ts` (one implementation; the overview takes the total from it instead of filtering readiness again). `removed` rows (published items moved back to draft) stay in the list but are not counted as "ready to publish", since they leave the release rather than go into it. The filter buttons reuse an existing pressed-toggle pattern from `src/client` if one fits (`aria-pressed` buttons); no new component library.

**Unit tests:** the count over a workspace where the release already holds every ready item is 0, and is 1 after one of them gets a new revision; new ready items count, new drafts and `removed` items do not; the count covers items past `MAX_CHANGES`; the overview renders "Changed since" before "Needs attention"; the attention filter shows a button per present kind with its count, shows only that kind's rows when pressed, and shows all again on "All"; no filter row with a single kind.

**Acceptance criteria**
- [ ] With the production data (835 published, 1 edited), the screen shows 1 ready to publish, not 835.
- [ ] No overall ready count appears on `/author`.
- [ ] "Changed since release N" is above "Needs attention before publishing".
- [ ] Choosing a kind in "Needs attention" shows only rows of that kind; "All" restores the list.

**Decisions made in the build:** `changedSince` now also returns `ready`, the number of `new` or `changed` rows whose item is ready, counted over every row before the list is cut at `MAX_CHANGES`; `loadOverviewFrom` passes it on as the overview's `ready` (the field keeps its name, and the schema documents it as the ready changes). The publish panel gets a `removed` flag (whether any listed row is `removed`) beside `ready`; it is read from the listed rows, which is enough because with no ready change every row sorts as `removed` or `new`, and removed rows come first. With `ready` 0 and nothing removed the ok line reads "Nothing new to publish, all references found"; with `ready` 0 and something removed it reads "0 changes ready, all references found". The filter keeps its choice only while that kind is still in the list: after a fix and a refresh that removes the last row of the chosen kind, the list shows everything again. The "All" button uses a neutral solid outline, and the pressed kind button fills its chip (solid: rubric, dashed: neutral), reusing the `aria-pressed` button approach of the readiness toggle in the same screen.
