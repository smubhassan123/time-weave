# M74 — Faster Draft/Ready toggles and editor saves

[← M73](m73-author-overview-changes.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, author UI | 4 | M29, M73, PR #72, PR #75 |

**Summary:** A Draft/Ready toggle and an editor save stop running the whole-workspace check more than once, the check reads only the columns it uses, and every check, save and publish logs how long each stage took, so the deferred speed work is chosen from measured numbers.

From Mubashir (2026-12-08), "PR 1" of the Decisions section in the investigation doc "Why Draft/Ready changes are slow" (https://claude.ai/artifact/T28pUL4TAdfX2ngvcLYqG7): take small, low-risk steps first and add timing logs wherever possible. Measured live: a toggle takes about 5.5 s, of which the save is about 0.95 s; the rest is `planRelease` run twice (once in the save response, once in the overview refresh). An editor save runs it twice too (save check, then `useBounds` asking `/author/bounds` again).

**Scope**
1. **Toggle without check.** The workspace screen's Draft/Ready toggle (`src/client/author/changes-list.tsx`) saves through a path that answers without the workspace check (`saveEditWithoutCheck`, already used by import and Mark all ready). The `router.refresh()` of the overview supplies the check. Other callers of `POST /author/edits` keep getting the check.
2. **Optimistic, locked toggle.** The pressed state flips the moment the author clicks. Both Draft and Ready buttons of that row stay disabled until the save AND the refresh have finished (the person's rule, 2026-12-08). A refused save flips the toggle back and shows the error.
3. **One plan per editor save and per open.** The event and entity editors (and anything else using `useBounds` after a save) get the check and the open event's dates from the same `planRelease` run: the save response (or one read on open) carries the bounds the editor needs, and the second `/author/bounds` call after a save is dropped. `boundsFrom`/`pathTimingFrom` keep working for other callers, sharing the code that turns a plan into bounds.
4. **The check reads only what it uses.** `readManifest` (`src/server/release/manifest.ts`) selects only the version columns the plan, check, build and preview actually read, instead of whole rows (about 40% less data; `body_text`/`body_search` and the other derived text columns are never read). No column is dropped here; M75 (PR 2) drops `body_text`, `body_search`, `about_text`, `about_search`, `note_text`, `note_search` and `narrative_search`, so the select lists must not name them.
5. **Stage timing logs.** Every check, save and publish logs one line per run through the existing `logMetric` helper: duration per stage (sign-in where measurable, save, manifest read, rich-text derive, compile, solve, release write), request count and rows read. Publish also stores the same stage timings in its operation report (`operations.report`), because Vercel keeps logs for only an hour.

**Must not change:** what a save validates (auth, edit schema, readiness rules, one transaction with the undo log), what publish checks (it still plans fresh and runs the full check), the public API, the database schema (no migration in this milestone).

**Unit tests:** the toggle route path saves without running `planRelease`; the default edit route still answers with the check; the toggle shows the new state while pending, keeps both buttons disabled until the save and the refresh finish, and reverts with the error on refusal; an editor save runs `planRelease` once and its response carries the open event's bounds equal to what `boundsFrom` answers for the same data; `readManifest` asks only for the listed columns and the plan built from them equals the plan from full rows (fixture data); the stage timing collector reports each stage and the request/row counts; publish's operation report holds the stage timings on success and on a blocked or failed run.

**Acceptance criteria**
- [ ] A Draft/Ready toggle runs the workspace check once (in the refresh), not twice.
- [ ] The toggle flips at once, both buttons stay locked until the refresh is done, and a refusal flips it back with the error.
- [ ] An event or entity editor save runs one plan, with no follow-up `/author/bounds` request.
- [ ] The manifest read selects named columns, not `*`, for version tables.
- [ ] Check, save and publish each log their stage timings; a publish's operation report carries them.
- [ ] Save validation and publish's full check are unchanged; no migration.
