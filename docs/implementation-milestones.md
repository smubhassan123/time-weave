# Implementation milestones

**Source plan:** [`time-weave-plan.md`](../time-weave-plan.md). Section numbers (§) refer to it.
**Rule:** each milestone is one pull request that can be reviewed and merged on its own, leaves `main` deployable, and keeps CI green.
**Testing policy:** every PR ships **unit tests only**, written in Vitest against TypeScript code. There is no database test suite (no pgTAP and no Postgres integration tests): migrations, access rules, and SQL functions are checked by hand on the local Supabase stack against each milestone's acceptance criteria. No Playwright and no browser automation until the app is complete. Browser user flows are listed in [M47](#m47--browser-user-flow-test-catalogue) for a manual pass or a later Playwright suite.
**UI designs:** the locked designs in [`docs/design`](design/README.md) (v2, "Read first, then weave"). UI milestones name the boards they build (W = web, M = mobile); superseded v1 boards are not built. Each UI PR links its boards.
**Plan dependency:** the designs rely on shared-event perspectives (plan §2.9: each participation has its own headline and account; sub-events) and the Tiptap rich-text story editor. Neither is on `main` in `time-weave-plan.md` yet. M5, M8, M26, and M35 assume them and should be checked against those sections once merged.

## Decisions carried into this plan

| Topic | Decision |
|---|---|
| Stack (§17 open decision) | Next.js (App Router) + TypeScript on Vercel; Supabase for PostgreSQL, Auth, and Storage. Vercel's CDN caches public routes keyed by release (§9.1). |
| Timing engine | Pure TypeScript library with exact `BigInt` arithmetic and no I/O, so the same build runs in the author's browser and in publishing (§4.2). |
| Dates and calendars | One standalone module, `src/lib/calendar`, with no dependencies and no imports from the rest of the app. It holds every calendar plug-in (Gregorian, Julian, Hijri), precision buckets, elapsed-year envelopes, and display labels. Lint rules ban date handling anywhere else. No third-party date library (JS `Date`, Luxon, date-fns, Temporal) fits the range, calendars, and uncertainty the plan needs. |
| Users | One author signs in (with multi-factor sign-in, §13.4). Readers never sign in in MVP 1 and can read everything that is published. |
| Reader progress | "Continue reading", read marks, and display settings kept in a first-party cookie using the same versioned schema as the MVP 2 reader tables (§12.2). Bookmarks wait for MVP 2, as in the designs. |
| Background jobs | None. Publishing runs inside the request (§4.1). Maintenance is a local `npm run cleanup` script that only the author runs (M44). |
| Exports | Deferred until after M47 (P1); the share dialog's data download stays hidden until then. |
| Reader accounts (MVP 2) | Deferred until after M47 (P2). |
| Rich text | Tiptap for the event story and each participant's account (W6t, M8t), stored as validated JSON. |
| Code quality | ESLint + Prettier with strict rules, a pre-commit hook, and CI that fails on any warning (M2). |

## Overview

| # | Milestone | Plan phase |
|---|---|---|
| **Foundation** | | |
| M1 | Architecture and database schema decisions (ADRs) | 0 |
| M2 | Repository scaffold, ESLint + Prettier rules, and CI | — |
| M3 | Supabase project and local stack | 2 |
| M4 | Vercel project, environments, and caching baseline | — |
| M5 | Migration: authored content and author access | 2 |
| M6 | Migration: timing rules, releases, results, and assets | 2 |
| M7 | Generated DB types and data-access layer | 2 |
| **Contracts, calendars, and fixtures (Phase 0)** | | |
| M8 | Domain types and API schemas | 0 |
| M9 | Calendar module: core, Gregorian, and Julian | 0 |
| M10 | Calendar module: Hijri plug-in | 0 |
| M11 | Calendar module: elapsed-year envelopes and ages | 0 |
| M12 | Islamic history domain profile | 0, 3 |
| M13 | Acceptance fixtures | 0 |
| **Timing engine (Phase 1)** | | |
| M14 | Exact arithmetic and strict weights | 1 |
| M15 | Rule compiler and group discovery | 1 |
| M16 | Reference solver | 1 |
| M17 | Production solver with potentials | 1 |
| M18 | Order, difference bounds, cross-section, and period membership | 1 |
| M19 | Explanations, rule checker, and duration ranges | 1 |
| **Workspace and publishing (Phase 2)** | | |
| M20 | Workspace edit service, revisions, undo, and archiving | 2 |
| M21 | Release builder: manifest, validation, solve, and reuse | 2 |
| M22 | Atomic publish, operations, and limits | 2 |
| **Authoring tools (Phase 3)** | | |
| M23 | Author sign-in and author API | 3 |
| M24 | Author workspace shell and person editor (W14) | 3 |
| M25 | Event editor: what, when, and who (W6t) | 3 |
| M26 | Stories, parts, and sub-events with Tiptap (W6t, M8t) | 3 |
| M27 | Workspace screen: checking, readiness, publishing (W13) | 3 |
| M28 | JSON/CSV import (W13) | 3 |
| M29 | Reading path editor (W15) | 3 |
| **Public read API (Phase 4)** | | |
| M30 | Public read API | 4 |
| M31 | Cross-section API | 4 |
| **Public reading experience (Phases 4–5)** | | |
| M32 | Design system and public shell, display settings (W12, M14) | 4 |
| M33 | Home and "continue reading" (W1, M1) | 5 |
| M34 | Read one life (W2, M2, M3) | 4 |
| M35 | Read an event from someone's side; everyone in it (W8, M10, W2b, M2b) | 4 |
| M36 | Weave canvas: threads and marks (W3, M5, Main) | 4 |
| M37 | Weave canvas: moving, zooming, weaving in (W3, W4b, M5, M5b, M4) | 4 |
| M38 | Reading line and life at a moment (W3, M5) | 4 |
| M39 | Event opened from the weave (W4, M6) | 4 |
| M40 | Person page and undated events (W7, M9, W9, M11) | 4 |
| M41 | List view and search (W10, M12, W11, M13) | 4–5 |
| M42 | Sharing, editions, and old links (W12, M14) | 5 |
| M43 | Reading paths for readers | 5 |
| M44 | Attachments, imagery policy, and on-demand cleanup script | 5 |
| **Scale and launch (Phases 6–7)** | | |
| M45 | Density and performance (M45a–M45d) | 6 |
| M46 | Launch readiness (MVP 1) | 7 |
| **Testing** | | |
| M47 | Browser user-flow test catalogue | — |
| **After M47** | | |
| P1 | Exports (JSON/CSV) | 5 |
| P2 | Reader accounts (MVP 2) | MVP 2 |

---

## Foundation

### M1 — Architecture and database schema decisions (ADRs)

**Goal:** settle the decisions everything else depends on before any code. Documentation-only PR.

**Scope**
- `docs/adr/0001-stack.md`: the decisions table above, and answers or defaults for every §17 open decision (Hijri variant and tolerance, transliteration scheme, honorific conventions, launch language English, release retention, analytics stance).
- `docs/adr/0002-database-schema.md`: every table from §6.4, §12.3 (reader tables, designed now and built in P2), and §13.1, with columns, types, keys, foreign keys, checks, and indexes from §6.7. Adds `authors (user_id)` for the single author and readiness columns (`ready | draft`) on entities, events, and reading paths (§7.4).
- `docs/adr/0003-coordinates-and-ranges.md`: seconds from a declared epoch as `numeric`, decimal strings in APIs, `numrange` with explicit inclusivity, `null` only for an unbounded side (§5.1, §5.11, §6.6).
- `docs/adr/0004-access-model.md`: the database denies anonymous access to every table. The public read API runs on the server and reads only released data. Author routes require the author role. The service-role key exists only in server code and the local cleanup script.
- `docs/adr/0005-testing.md`: the testing policy above.

**Unit tests:** none (no code).

**Acceptance criteria**
- [ ] Every row of §6.1 maps to a table, an object-storage prefix, browser memory, or a cookie.
- [ ] No column stores a guessed or display date.
- [ ] Every §17 open decision has a chosen default or is marked as blocking a named milestone.
- [ ] Approved by the author.

### M2 — Repository scaffold, ESLint + Prettier rules, and CI

**Goal:** an empty but working Next.js app with strict tooling.

**Scope**
- Next.js App Router + TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), path aliases.
- **Prettier:** committed `.prettierrc` and `.prettierignore` (build output, generated DB types, lockfile).
- **ESLint** (flat config) with `eslint-config-prettier`:
  - `typescript-eslint` `strict-type-checked` and `stylistic-type-checked`;
  - `next/core-web-vitals`, `react-hooks`, `jsx-a11y` (§10.9);
  - import ordering, no cycles, no unused code, no default exports outside Next.js route files;
  - `eqeqeq`, `curly`, `no-console` (warn/error allowed), `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`;
  - import boundaries: `src/lib/calendar` imports nothing else in the app; `src/lib/timing` imports only `src/lib/calendar` types and nothing from Next.js, Supabase, or `src/app`; client components cannot import `src/lib/server`;
  - exact arithmetic in `src/lib/timing`: `parseFloat`, `Number(...)`, and `Math.*` banned;
  - dates in one place: `Date`, `Intl.DateTimeFormat`, and date libraries banned outside `src/lib/calendar`, except audit timestamps in `src/lib/server`;
  - `--max-warnings=0`.
- Scripts: `format`, `format:check`, `lint`, `lint:fix`, `typecheck`, `test`.
- Husky + lint-staged pre-commit hook; `.editorconfig`; VS Code recommended extensions.
- Layout: `src/app`, `src/lib/calendar`, `src/lib/timing`, `src/lib/domain`, `src/lib/profile`, `src/lib/server`, `src/components`, `supabase/`.
- Vitest + fast-check with coverage; GitHub Actions running format check, lint, typecheck, and tests.

**Unit tests**
- Smoke test for Vitest and fast-check.
- Lint fixture tests: an engine file importing `next` or using `parseFloat`, and a UI file calling `new Date()`, each fail lint.

**Acceptance criteria**
- [ ] All four checks pass locally and in CI with zero warnings.
- [ ] The pre-commit hook fixes or blocks a misformatted or rule-breaking commit.
- [ ] `npm run dev` serves a placeholder page.

### M3 — Supabase project and local stack

**Scope**
- Create the hosted Supabase project; `supabase init`, commit `config.toml`, link it. Record region and project ref in the README, never keys.
- Auth: email sign-in on, public sign-ups off, TOTP multi-factor enabled (§13.4).
- Extensions: `btree_gist`, `pgcrypto`, `unaccent`, `pg_trgm` (search, M41).
- Private storage bucket `attachments`.
- `.env.example` with the Supabase URL, anon key, and service-role key; a Zod env-config module.

**Unit tests:** env-config fails fast with a clear message for a missing or malformed variable.

**Acceptance criteria**
- [ ] `supabase start` and `supabase db reset` work from a fresh clone; the first migration is applied to the hosted project.
- [ ] Sign-ups are rejected; the bucket is private; no secret is committed.

### M4 — Vercel project, environments, and caching baseline

**Scope**
- Vercel project linked to the repo; `main` deploys to production; every PR gets a preview.
- Environment variables for Production and Preview; the service-role key is server-only.
- Supabase server and browser client factories (`@supabase/ssr`).
- `GET /api/health` with app version and a DB round-trip status.
- A cache-header helper: release-keyed routes cache for a long time, `/releases/current` for a short time (§9.1).

**Unit tests:** health handler `ok`/`degraded` with a stubbed DB; cache helper output for release-keyed and current-release routes; the browser client never sees the service-role key.

**Acceptance criteria**
- [ ] A PR preview serves the placeholder page and `/api/health` reports `ok`.

### M5 — Migration: authored content and author access

**Goal:** the workspace tables for authored content (§6.2, §6.4).

**Scope**
- `entities`, `entity_versions` (names payload, aliases, `is_ongoing`, `honorific_key`, `imagery_policy`), `events`, `event_versions` (`kind`, `display_class`, `place_id`, Arabic title, `story` as Tiptap JSON, `look`, `parent_event_id` for sub-events), `participations`, `participation_versions` (`role_key`, `role_label`, `implied_rules_enabled`, `headline`, `account` as Tiptap JSON), `places`, `sources`, `source_links`, `reading_paths`, `reading_path_items`, `workspace_edits`.
- Readiness columns, `archived_at`, and `redirect_to_*` columns (§7.4, §7.7).
- `authors (user_id)` and an `is_author()` function.
- Version tables are append-only (triggers reject update and delete).
- Indexes: participations by `entity_id` and `event_id`; slugs.
- Access: no anonymous access; the author has full access.

**Unit tests:** none; SQL only.

**Acceptance criteria** (checked by hand on the local stack; SQL recorded in the PR)
- [ ] Migration applies cleanly locally and on the hosted project.
- [ ] Anonymous requests cannot read or write any table; a signed-in non-author cannot write; the author can.
- [ ] Version rows cannot be updated or deleted.
- [ ] Every entity requires a `lifespan_event_id` (enforced by a deferred constraint or trigger).

### M6 — Migration: timing rules, releases, results, and assets

**Scope**
- `timing_rules`, `timing_rule_versions` (kinds include age and elapsed calendar years, with `year_count_form`).
- `releases`, `release_items`, `site_state` (one row), `release_components`, `component_results`, `resolved_events` exactly as §6.5, `bound_explanations`.
- `operations` (publish status), `assets`, `event_assets`.
- GiST indexes on `possible_extent` and `start_window`; release items by `(release_id, item_type, item_id)`; rule lookups in both endpoint directions (§6.7).
- Checks: no `NaN` or infinite `numeric`; non-empty windows; valid bound kinds.

**Unit tests:** none; SQL only.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] `numrange(100,100,'[]')` stores and overlaps a viewport containing 100.
- [ ] Empty windows and unknown bound kinds are rejected.
- [ ] `site_state` cannot hold more than one row.
- [ ] Anonymous requests cannot read or write any of these tables.

### M7 — Generated DB types and data-access layer

**Scope**
- `npm run db:types` wrapping `supabase gen types typescript`; committed types, regenerated whenever a migration changes.
- Repositories in `src/lib/server/repo/*` for every table group.
- Codecs: `numrange` text ⇄ bound objects, `numeric` ⇄ decimal strings.

**Unit tests:** the range codec round-trips every inclusivity combination, singletons, and `null` sides; the decimal codec rejects `NaN` and `Infinity` and keeps large values exact; repositories build the expected queries against a mocked client.

**Acceptance criteria**
- [ ] Nothing outside `src/lib/server` imports the Supabase client.

## Contracts, calendars, and fixtures (Phase 0)

### M8 — Domain types and API schemas

**Scope:** Zod schemas and types for entities (types, names, ongoing), events (kind, display class), participations, role properties (`exists_during | ends_in_event | begins_in_event | after_end | none`), sources, places, and reading paths (with a perspective per path and per step). Tiptap JSON schemas for stories and accounts. One payload schema per rule kind from §5.8, including age and "N calendar years after" with a required calendar and year-count form. Bounds, bound kinds, normalization state, and the public response shapes from §9.5.

**Unit tests:** each rule kind accepts a valid example and rejects missing endpoints and non-finite constants; an age rule without a calendar is rejected (§5.9); "strictly during" is rejected; month or year elapsed gaps are rejected (§5.8); "X after Y" normalizes to `Y.end < X.start`.

**Acceptance criteria**
- [ ] Every §5.8 row has a schema or an explicit rejection.

### M9 — Calendar module: core, Gregorian, and Julian

**Goal:** the reusable date module that owns every calendar rule (§5.1–§5.7).

**Scope**
- `src/lib/calendar` with one public entry point and a README describing its API.
- The calendar plug-in interface from §5.2: validate at day, month, or year precision; convert a bucket to an axis interval with inclusivity; convert axis values to labels; elapsed-year envelope (filled in M11); policy version.
- Gregorian (proleptic) and Julian plug-ins built on day-number algorithms; astronomical years; BCE/CE labels.
- CE display convention: Julian before 15 October 1582, Gregorian after, with a legend string (§5.2).
- Precision table from §5.4, approximate wording (§5.12), and unsupported input saved as pending text (§5.6).
- Inclusive "ended on" converts to the exclusive end of the bucket (§5.7).
- Label helpers: "In …", "Sometime between …", "Before/After …", and axis tick labels for any zoom level.

**Unit tests:** an oracle table of known day numbers from an independent source (Calendrical Calculations) covering BCE, year 0, leap years, and the 1582 switch; invalid dates rejected; year-only input gives the whole-year window; label output for each precision.

**Acceptance criteria**
- [ ] The module imports nothing from outside itself; its API is documented.
- [ ] No path turns unknown or approximate input into hard bounds.

### M10 — Calendar module: Hijri plug-in

**Scope:** the §5.3 policy: arithmetic variant (civil epoch, 16 July 622 Julian, the standard leap pattern), the day tolerance (default ±2 days, versioned), month and year spans widened by the tolerance, dual labels such as "3 AH (624–625 CE)", the "intercalation uncertain" flag (widen by a chosen tolerance or stay pending), and no Hijri numbering before 1 AH.

**Unit tests:** conversions against an independent oracle around the epoch, month boundaries, and leap years; a Hijri day widens by exactly the tolerance; "3 AH" spans two CE years; intercalation-uncertain never adjusts silently.

**Acceptance criteria**
- [ ] The §14.1 Hijri day, Hijri year, and calendar-oracle rows pass.

### M11 — Calendar module: elapsed-year envelopes and ages

**Scope:** `minElapsed(N)` and `maxElapsed(N)` for Gregorian, Julian, and Hijri (§5.9); age-form and era-form envelopes; "about N years" stays a label; conversion of elapsed-time bounds back to "between X and Y lunar/solar years".

**Unit tests:** envelopes are never narrower than brute-force exact arithmetic over many start dates; age and era forms produce different, documented envelopes; age display rounds conservatively outward.

**Acceptance criteria**
- [ ] The §14.1 lunar-age and year-count-form rows pass.

### M12 — Islamic history domain profile

**Goal:** the profile as configuration and data (§11); nothing here reaches the engine.

**Scope:** entity types and lifespan endpoint names; the name schema (ism, nasab, kunya, laqab, nisba, Arabic script, transliteration, English form) with a validator; the starter role vocabulary with role properties; honorific keys and display forms; starter eras; the imagery policy; default display calendars (AH/CE) and lunar ages.

**Unit tests:** the name validator accepts the Abu Bakr example and rejects malformed payloads; every role declares a property; a new role without a property is rejected; honorifics never appear inside stored names.

**Acceptance criteria**
- [ ] The engine has no import from `src/lib/profile` (lint boundary).

### M13 — Acceptance fixtures

**Scope:** the §3 worked examples (the Hijra with three roles, Meccan and Medinan phases, the Uḥud cross-section) and every engine-level §14.1 row as data, each with expected bounds, order answers, and cross-section results.

**Unit tests:** every fixture validates against M8 schemas; a test fails if an engine-level §14.1 row has no fixture.

**Acceptance criteria**
- [ ] Phase 0 exit gate: every accepted input has an explicit meaning; every unsupported input has a pending behavior.

## Timing engine (Phase 1)

### M14 — Exact arithmetic and strict weights

**Scope:** `BigInt` rationals (parse, add, negate, compare, format); weights as a value plus a count of strict steps, compared lexicographically (§5.10).

**Unit tests:** property tests for arithmetic laws; a zero-sum cycle with a strict edge is negative; parsing rejects `NaN`, `Infinity`, and empty strings.

**Acceptance criteria**
- [ ] No floating-point arithmetic in the engine (lint rule from M2).

### M15 — Rule compiler and group discovery

**Scope:** compile every rule kind into strict-aware edges; built-in named rules for momentary equality, duration positivity, lifespans (with ongoing entities having no end point), implied participation rules that can be switched off per participation (§2.4), and elapsed-year envelopes; grouping over all event-to-event constraints excluding the origin (§8.3).

**Unit tests:** table tests per §5.8 row; each role property produces exactly its §2.4 constraints; disabled implied rules produce none; containment alone joins a group; two unrelated dated events stay in separate groups; built-in rules carry distinct ids.

**Acceptance criteria**
- [ ] Every M8 rule kind compiles or is rejected with a typed error.

### M16 — Reference solver

**Scope:** strict-aware all-pairs closure per group; consistency over all points; endpoint windows and bound kinds; an incompatible rule set and no windows on inconsistency (§8.4 steps 1–2).

**Unit tests:** all engine fixtures from M13; property tests (order independence, monotonic narrowing, redundant-rule invariance); exhaustive enumeration as an oracle for small closed integer networks; hand-proven strict fixtures.

**Acceptance criteria**
- [ ] Undated cycles and same-day order pass; no windows after an inconsistency.

### M17 — Production solver with potentials

**Scope:** consistency from a synthetic super-source reaching every point, yielding a feasible potential function; shortest paths from and to the origin for bounds; strict-aware reweighting; incremental potential updates for live checking (§8.4 steps 3–6).

**Unit tests:** equivalence with the reference solver on fixtures and random graphs, including one dominant large group; incremental results equal a full re-solve after random edit sequences.

**Acceptance criteria**
- [ ] Solves a synthetic 500-event, 50-entity dataset fast enough for live checking (budget set in this PR).

### M18 — Order, difference bounds, cross-section, and period membership

**Scope:** pairwise order (`before | after | same_time | unknown`); difference bounds; cross-section status and age at an event, instant, or span (§9.3); "possibly / definitely in a period" (§9.4).

**Unit tests:** Uḥud fixture statuses come from order, not windows; ages from difference bounds are tighter than subtracting windows; Ḥamzah's death falls inside Uḥud; burial after death raises no false contradiction; an event straddling the Meccan/Medinan boundary is "possibly in" both; ongoing entities use birth only.

**Acceptance criteria**
- [ ] All §14.1 cross-section and period rows pass.

### M19 — Explanations, rule checker, and duration ranges

**Scope:** derivation chains for each finite bound, naming built-in rules (§8.6); conflict chains; a feasible-assignment checker; possible extent and definite core (§10.4) and their range serialization; a browser bundle of the engine for live checking (M27).

**Unit tests:** "ʿAlī was born before Badr" cites the participation and the built-in rule; conflict rules solved alone are inconsistent; the checker rejects a midpoint assignment for `0 <= X < Y <= 1`; every §10.4 extent/core case.

**Acceptance criteria**
- [ ] Phase 1 exit gate met; explanations reference rule-version ids, not text.

## Workspace and publishing (Phase 2)

### M20 — Workspace edit service, revisions, undo, and archiving

**Scope:** save a batch of edits as immutable versions plus one `workspace_edits` record; rule replacement leaves one active version; undo as a new revision; readiness flags; archiving checks participations, paths, and rules, never cascades, and sets redirects (§7.3, §7.4, §7.7). Saving is never blocked by contradictions.

**Unit tests** (in-memory repository fakes): a contradictory edit still saves; replacement deactivates the old version; undo restores prior content as a new revision; archiving an event used by a rule is refused with a list; a duplicate archive sets a redirect.

**Acceptance criteria**
- [ ] The service never touches releases.

### M21 — Release builder: manifest, validation, solve, and reuse

**Scope:** steps 2–6 of §7.5: manifest from ready items; draft exclusion with re-checking; reference validation; normalize, compile, and solve every group; reuse component results by input hash (excluding titles, bodies, and sources); write results and explanations.

**Unit tests:** a ready rule pointing at a draft event blocks with a clear message; a content-only change reuses every component result; removing a bridge rule splits a group; any contradiction or empty window stops the build.

**Acceptance criteria**
- [ ] Nothing the builder writes is visible to readers until M22 moves the pointer.

### M22 — Atomic publish, operations, and limits

**Scope:** a SQL function that advances `site_state` only when it still equals the candidate's parent (§7.5 step 7); `operations` status for publish requests; configurable limits on group size and publish runtime, reported rather than truncated (§13.3); a cache-purge hook for release-independent routes.

**Unit tests:** the §7.6 state machine; a limit breach fails the operation with a resource reason, distinct from a contradiction; a crash leaves the current release in place.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] Two publishes from the same parent produce exactly one release.
- [ ] Readers never observe a mixed release.

## Authoring tools (Phase 3)

The author screens follow the designs marked "Build" in [`docs/design`](design/README.md): W13 (workspace), W14 (person editor), W6t and M8t (event and story editor with Tiptap), and W15 (path editor). W6 and M8 are reference only.

### M23 — Author sign-in and author API

**Scope:** author sign-in with multi-factor; an author guard on every `/author/*` route; `POST /author/edits`, `GET /author/check`, `POST /author/releases`, `GET /author/operations/{id}`, `GET /author/releases` (§9.5).

**Unit tests:** every author route rejects anonymous and non-author callers; request and response shapes match M8; an edit returns its check status.

**Acceptance criteria**
- [ ] On the preview deployment, only the author can reach author routes; there is no sign-up path.

### M24 — Author workspace shell and person editor (W14)

**Scope:** the author navigation from the designs (Overview, Entities, Events, Reading paths, Sources, Releases) with the consistency status and "Publish release" button in the header; the person/entity editor with name parts, Arabic script, honorific, image rules, birth and death rules, the ongoing flag, and duplicate warnings (§7.1).

**Unit tests:** form-to-payload mapping; name-part validation messages; duplicate suggestions by similar names.

**Acceptance criteria**
- [ ] The author can create and edit a person, polity, or group, including lifespan rules.

### M25 — Event editor: what, when, and who (W6t sections 1–3)

**Scope**
- **What happened:** title, Arabic title, kind (a moment or lasted a while), "show it as" (event, period, phase, tenure, residence), place.
- **"Is this already here?":** similar events shown first, with "Open that event" or "It's a different event", so shared events stay one event.
- **When:** date entry in AH or CE at day, month, or year precision, "between" windows, duration ranges, and order rules (after, before, same time, at or before, meets, inside) through the calendar module, each with a plain-language "Means: …" line. "+ Add a timing rule" covers dates, order, gaps, durations, and ages.
- **Who was there:** participants with roles and the implied-rules toggle.
- Entry points: "New event", and on the weave (when the author is signed in) a long-press or button on a thread near where the event belongs.

**Unit tests:** payload mapping for every rule kind; "Means: …" text for every rule kind, including the Hijri two-day allowance; the "N years after" control requires a form and calendar; similar-event matching.

**Acceptance criteria**
- [ ] Every M8 rule kind can be created, replaced, and removed from the UI.

### M26 — Stories, parts, and sub-events with Tiptap (W6t, M8t)

**Scope**
- The Tiptap rich-text editor for the shared event story and for each participant's own account and headline, stored as validated Tiptap JSON (no raw HTML).
- Media in the story, the event "look" (header theme), and sources per event, per participation, and per rule.
- "Preview as" a participant, and "split into a sub-event" when one part needs its own date or order (a child event placed inside the parent with a containment rule).
- The mobile story editor (M8t).

**Unit tests:** Tiptap JSON schema validation rejects unknown nodes and scripts; the renderer outputs the same text on server and client; splitting into a sub-event creates a child event and a containment rule; preview-as picks the right headline and account.

**Acceptance criteria**
- [ ] A story written in the editor renders identically on the public event page.

### M27 — Workspace screen: checking, readiness, and publishing (W13)

**Scope:** the engine runs in the browser after each save (§7.2). The workspace shows "Needs attention before publishing" (rule clashes linked to their rules, including built-in rules; ready rules pointing at drafts; pending dates that don't block), "Changed since release N", draft/ready toggles, the publish panel with notes and a full check, and release history. Saving is never blocked.

**Unit tests:** each attention item type renders with a working link; the publish button shows "fix N issues first" while blockers exist; release history order.

**Acceptance criteria**
- [ ] The author can resolve a seeded contradiction and publish.

### M28 — JSON/CSV import (W13)

**Scope:** `POST /author/imports` and the import panel; files mirror the API schemas; records land as drafts; stable ids and slugs update rather than duplicate; a summary such as "296 people added as drafts · 3 rows need fixing" (§7.8).

**Unit tests:** valid files import; invalid rows report row-level errors without partial writes; re-importing the same file changes nothing; an updated file creates new versions.

**Acceptance criteria**
- [ ] Phase 3 exit gate: the starter dataset (§11.8) can be imported, checked, and published.

### M29 — Reading path editor (W15)

**Scope:** order events and lifespan endpoints, write notes, and choose the perspective (whose eyes) for the whole path and per step; readiness like other items (§2.7).

**Unit tests:** reordering keeps stable ids; a per-step perspective overrides the path perspective; path order adds no timing rules.

**Acceptance criteria**
- [ ] The author can build and publish "The road to Badr".

## Public read API (Phase 4)

### M30 — Public read API

**Scope:** `GET /releases/current`, entity pages, a life's contents (chapters and events in time order or the author's telling), events read as a participant (their part, the shared story, others with headlines paged), comparison/weave data for a viewport, order, and unplaced groups (§9.5). Release pinning, release-bound cursors, and release-keyed cache headers. Only released data; no session needed.

**Unit tests:** a shared event is one payload with every participation; reading as a participant returns their part first; participant lists page by headline only; adding a life leaves other bounds unchanged; fully unbounded events appear only as unplaced; cursor tampering is rejected; no `displayDate` in timing.

**Acceptance criteria**
- [ ] Every route works anonymously and reads only released data.

### M31 — Cross-section API

**Scope:** `/r/{release}/cross-section?entities=…&at=event:{id}|date:{value}` returning status, age range, roles, office, residence, and era per life, plus the nearest events above and below when nothing is on the line (§9.3), cached per release.

**Unit tests:** the Uḥud fixture; date and span cursors; nearest-event lookup.

**Acceptance criteria**
- [ ] Responses match M18 results exactly.

## Public reading experience (Phases 4–5)

Each milestone builds the web (W) and mobile (M) boards named in its title. Superseded v1 boards are not built.

### M32 — Design system and public shell

**Scope:** the design tokens from `docs/design/README.md` (ground, paper, ink, rubric, gilt, washes, night plate, thread pigments), Newsreader, Inter, and Amiri fonts, bidi isolation for Arabic names, the public header and navigation, responsive layout for web and mobile, localizable strings (English at launch), and the display settings panel (W12, M14): calendars, lunar or solar ages, honorific form, Arabic script.

**Unit tests:** token values match the design table; settings persist to the reader cookie and read back; Arabic names are wrapped in bidi isolation.

**Acceptance criteria**
- [ ] No sign-in prompt appears anywhere for readers.

### M33 — Home and "continue reading" (W1, M1)

**Scope:** the home page: headline, "Continue reading" (from the reader cookie), "Start with a life" (people, empires, tribes), "How Time Weave works", featured weaves, and the author's tellings (reading paths). The reader-progress cookie: versioned with the MVP 2 schema (§12.2–§12.3), recording the last event read per life or path with its release id, read marks, and display settings, under the browser's size limit, with no tracking.

**Unit tests:** cookie codec round-trip; a corrupt or old-version cookie resets cleanly; progress resolves after a new release by id; "Continue reading" hides when there is no progress.

**Acceptance criteria**
- [ ] A reader returns days later and "Continue reading" opens the same event.
- [ ] No reader data reaches the database.

### M34 — Read one life (W2, M2, M3)

**Scope:** a life read event by event as articles: Arabic and English title, dates in AH and CE, age range, place, "How do we know when?", the person's part first, then the shared story, sources, and "others in this moment". Contents rail (web) and contents screen (mobile) grouped into chapters with read marks, in time order or the author's telling. ‹ › buttons and arrow keys (swipe only as a shortcut), and "x of N" position.

**Unit tests:** next/previous order for both orderings; read marks update; age text uses the chosen year type; keyboard navigation.

**Acceptance criteria**
- [ ] Flow 1 from the designs works on web and mobile.

### M35 — Read an event from someone's side, and everyone in it (W8, M10, W2b, M2b)

**Scope:** "Read as" switcher (any participant or Everyone; the date never changes), sub-events listed "within this event", the rest of the cast with roles and headlines loaded a page at a time, filter by part played, search within participants, "How we know", "Before or after?" comparisons with plain-language order answers, and "weave them in" from the list.

**Unit tests:** switching perspective never changes timing; paged participant loading; role filter counts; order answer text for before, after, same time, and unknown.

**Acceptance criteria**
- [ ] Flow 6 from the designs works on web and mobile.

### M36 — Weave canvas: threads and marks (W3, M5, Main)

**Scope:** the free canvas with time running top to bottom on web and mobile; one thread per life in its pigment; every mark from the `Main` board (known day, month or year, sometime-between, after or before, span, uncertain span, frayed life ends, continues, shared moment with a gilt stitch, period wash, undated, approximate, date being worked out); threads drift together at shared events; AH/CE time labels from the calendar module.

**Unit tests:** a pure mark model maps every resolved timing state to its design mark; all threads share one time scale; uncertain dots stretch across their whole window and never show a midpoint; shared events produce one stitch joining every participant thread.

**Acceptance criteria**
- [ ] Every mark on the `Main` board renders from real engine output.

### M37 — Weave canvas: moving, zooming, and weaving in (W3, W4b, M5, M5b, M4)

**Scope:** scrolling by wheel, trackpad, keys, scrollbar, or thumb; continuous zoom with labels and Hijri month ticks when zoomed in (W4b, M5b); hover and keyboard-focus previews on web and the docked focus card on mobile; "spread them out"; a shared-only filter; "Compare with…" from an event or "shared the most" (M4); the weave opens scrolled to the event being read; clicking a name returns to reading that life. Every action has a visible button.

**Unit tests:** zoom levels pick the right tick granularity; scroll position maps to time without float drift; "shared the most" ranking; focus order for keyboard users.

**Acceptance criteria**
- [ ] Flow 2 and flow 3 from the designs work on web and mobile.

### M38 — Reading line and life at a moment (W3, M5)

**Scope:** the fixed red reading line; dots crossing it light up; the panel showing who was alive, age ranges, offices, roles, and era in words; "nothing on the line" offers the nearest events above and below; "Earlier" and "Later" step one event at a time; "Jump" to a year such as "5 AH" or an event such as "Badr".

**Unit tests:** jump parsing for years in AH, CE, and BCE and for event names; panel text for every status; Earlier/Later order; an uncertain event crossing the line is shown as "possibly".

**Acceptance criteria**
- [ ] Flow 4 from the designs works on web and mobile.

### M39 — Event opened from the weave (W4, M6)

**Scope:** the right pane on web and a full sheet on mobile; an event opened from a person's dot reads as that person; Earlier and Later step through events without closing the pane.

**Unit tests:** opening from a thread sets the perspective; pane state is kept in the URL.

**Acceptance criteria**
- [ ] Opening Uḥud from ʿAlī's thread matches W4.

### M40 — Person page and undated events (W7, M9, W9, M11)

**Scope:** a person's page with name parts in every form, summary, life at a glance (birth and death windows, chapters, offices held), "shared most with", and where to begin; undated events drawn as a branching order with "date unknown", never as dates.

**Unit tests:** life-at-a-glance text for exact, uncertain, and ongoing lifespans; `A before B`, `A before C` gives two branches; equal rank never reads as simultaneous.

**Acceptance criteria**
- [ ] Flow 7 from the designs works on web and mobile.

### M41 — List view and search (W10, M12, W11, M13)

**Scope:** the weave as an accessible table with the same timing text; search across name forms, accents, and Arabic script, with results grouped into lives, events, places, and paths, each with a next step (§11.2).

**Unit tests:** the table matches the canvas data; the name normaliser maps "Abū Bakr", "Abu Bakr", "al-Ṣiddīq", and "أبو بكر" to the same person; result grouping and ranking.

**Acceptance criteria**
- [ ] **First private milestone:** with M30–M41, the author can see and read the curated history correctly.

### M42 — Sharing, editions, and old links (W12, M14)

**Scope:** "Share this view" with a link that keeps lives, zoom, reading line, open event, and perspective; "keep this exact edition" (release pinning, §9.1, §9.6) with fallback and notice when an edition is retired; notices for old-edition links and merged or archived events; slug redirects. The "Download the data behind this view" section stays hidden until exports ship (P1).

**Unit tests:** URL state round-trip; unknown parameters ignored safely; slug redirect mapping; edition fallback; merged-event redirect notice.

**Acceptance criteria**
- [ ] Flow 8 from the designs works, apart from data download.

### M43 — Reading paths for readers

**Scope:** reading a path through the same read-one-life view in "the author's telling" order, with each step in the perspective chosen in W15; progress and "continue reading" per path through the reader cookie.

**Unit tests:** a path step opens in its perspective; archived steps still resolve; path progress updates the cookie.

**Acceptance criteria**
- [ ] Phase 5 exit gate: a reader follows a path, leaves, and returns to the same event.

### M44 — Attachments, imagery policy, and on-demand cleanup script

**Scope**
- Media in event stories: upload to a temporary key, verify checksum and metadata, attach through an edit; classification for images on entities whose imagery policy forbids figurative images, checked at publish (§13.1, §11.7); files served through release-pinned paths.
- `npm run cleanup`: a local script only the author runs with the service-role key in their own `.env`. It is not deployed and never scheduled. It removes unattached temporary uploads past a retention period. Dry run by default; `--apply` deletes.

**Unit tests:** object keys ignore filenames; an unverified upload cannot be attached; a figurative image for a prophet blocks publish; cleanup never selects an attached or release-referenced file; a dry run deletes nothing.

**Acceptance criteria**
- [ ] The §14.1 imagery-policy row passes.

## Scale and launch (Phases 6–7)

### M45 — Density and performance

Four PRs, each unit-tested:

- **M45a Benchmarks and budgets:** datasets at the §8.4 planning sizes, including one dominant large group and an event with 300+ participants (Badr).
- **M45b Dense weaves:** canvas virtualization, label packing, and aggregation labeled "events that could fall in this period".
- **M45c One possible arrangement (optional):** validated joint witness only; omitted if not ready (§8.7).
- **M45d Layout stability:** reading line, open event, and scroll position preserved by event id across releases.

**Acceptance criteria**
- [ ] Measured targets hold; dense views state omitted detail.

### M46 — Launch readiness (MVP 1)

**Scope:** backup and restore runbook with a restore check of a pinned release; release retention, with old-release pruning added to the cleanup script (still run by hand); monitoring of §13.3 metrics; rate limiting on public routes; documented limits; accessibility, right-to-left, and honorific reviews.

**Unit tests:** retention selection never prunes the current release or one inside the retention window; rate-limit helper.

**Acceptance criteria**
- [ ] A restored environment reproduces a pinned release.

---

## M47 — Browser user-flow test catalogue

**Goal:** the flows that must work in a real browser once MVP 1 is built, for a manual pass now and a Playwright suite later. Adds no browser-testing dependency. Grouped by the nine flows on the `Flows` and `Flows-More` design boards; run each on web and on a phone-sized screen.

**Deliverable:** this catalogue with expected results, plus a recorded manual run (date, build, pass/fail per flow).

### Flow 1 · Read one life (W1, W2, M1–M3)
1. Visit without signing in; nothing asks you to sign in.
2. On Home, pick a person; the Prophet ﷺ is offered first.
3. The first event opens like an article with story, images, and sources.
4. Next and Previous buttons and arrow keys turn the page; swiping does the same on mobile.
5. Contents shows chapters, read marks, and lets you jump anywhere; switch between time order and the author's telling.
6. Close the browser, come back later; "Continue reading" on Home opens the same event.

### Flow 2 · Bring in another life (W2, W3, M2, M4, M5)
7. An event names who else shared the moment.
8. Weave one of them in with one tap, or from "shared the most".
9. The weave opens scrolled to the event you were reading.
10. Click any name to go back to reading that life alone.

### Flow 3 · Explore the weave (W3, W4, W4b, M5, M5b, M6)
11. Wheel, trackpad, keys, scrollbar, and thumb all move time; time runs top to bottom.
12. Dots crossing the red reading line light up.
13. Hover or keyboard focus shows a preview on web; the docked card shows it on mobile.
14. Open an event: the right pane on web, a full sheet on mobile.
15. Earlier and Later step one event at a time.
16. Zoom into a crowded stretch; roles appear on labels and Hijri month ticks appear.
17. "Spread them out" and the shared-only filter work and can be undone.
18. Shared events draw threads together with a gilt stitch.

### Flow 4 · Life at a moment (W3, M5, M6)
19. Stop anywhere; the reading line always marks a moment.
20. The panel says who was alive, their age ranges, offices, and era, in words.
21. A combatant at Uḥud whose birth window overlaps the battle still reads as alive.
22. With nothing on the line, the nearest events above and below are one click away.
23. Jump to "5 AH", to a CE or BCE year, and to "Badr".
24. Switch ages between lunar and solar.

### Flow 5 · Add an event, author only (W6t, M8t, W13)
25. The author signs in with multi-factor, reloads (still signed in), and signs out. There is no sign-up page.
26. Start a new event from the button, and from a thread on the weave.
27. Typing a title that matches an existing event shows it first; choosing it keeps the shared event as one.
28. Enter a Hijri month and year; the "Means: …" line shows the CE window with the two-day allowance.
29. Enter "3 AH"; labels read "3 AH (624–625 CE)".
30. Add a duration range and an order rule ("after Uḥud"); each shows a "Means: …" line.
31. Add "died at 63 lunar years"; the window widens conservatively and the explanation names the rule.
32. Enter an unsupported or regnal date; it saves as "date being worked out" with the original text.
33. Add participants with roles; implied rules appear in the live check. Turn them off for one participation.
34. Save a contradictory rule; the save succeeds, the live check names the rules that can't all be true.
35. Save as draft, then mark ready.

### Flow 6 · Read an event from someone's side (W4, W8, W2b, M2b, M10)
36. Open ʿAlī's dot on Badr; his part, headline, and account come first, then the shared story.
37. Switch "Read as" to another participant and to Everyone; the date never changes.
38. The rest of the cast loads a page at a time; filter by part played and search names.
39. The opening duels are listed within Badr and open as their own event.
40. "Before or after?" says "after", "before", or "order not known", with the reason.

### Flow 7 · Get oriented (W7, M9, W9, M11)
41. A person's page shows name parts in every form, summary, and where to begin.
42. Life at a glance shows birth and death windows, chapters, and offices held; ongoing groups read "continues".
43. Undated events appear as branches of known order, never as dates.

### Flow 8 · Find, adjust, share (W10–W12, M12–M14)
44. The list view shows the same weave as a readable table and works by keyboard.
45. Search "al-Ṣiddīq", "Abū Bakr", "Abu Bakr", and "أبو بكر"; each finds the same person, with results grouped by kind.
46. Change calendars, age type, honorific form, and Arabic script; every screen updates and the choice persists.
47. Share a view; the link restores lives, zoom, reading line, open event, and perspective.
48. Share with "keep this exact edition"; after a new release the link still shows that edition, and a retired edition falls back with a notice.
49. Open a link to a merged or archived event; you get a notice or a redirect, never a dead end.

### Flow 9 · Author: people, parts, paths, releases (W13–W15, W6t)
50. Edit a person's name parts, honorific, image rules, and birth and death rules; duplicates are flagged.
51. Write each participant's headline and account in the rich-text editor; "preview as" shows it as that person.
52. Split a part into a sub-event; it gets its own timing inside the parent.
53. Build a reading path, order its steps, write notes, and choose whose eyes for the path and for a step.
54. The workspace lists clashes, ready rules pointing at drafts, and pending dates, each linked to its fix.
55. Import a CSV; rows arrive as drafts, bad rows are listed, and re-importing doesn't duplicate.
56. Publish with notes; publishing is blocked while clashes remain, then succeeds after fixing them.
57. Publish twice quickly or from two tabs; exactly one release is created.
58. A reader with the site open keeps seeing the earlier release until they reload.
59. Attach calligraphy to a story about a prophet; it publishes. A figurative image blocks publishing.

### Presentation
60. Every timing state on the `Main` board is distinguishable without color.
61. Use large text, light and dark appearance, and right-to-left names on web and mobile.

**Acceptance criteria**
- [ ] Every flow has written expected results before testing starts.
- [ ] A full manual pass is recorded against a production-like deployment.
- [ ] A later Playwright suite maps one-to-one to these flow numbers.

---

## After M47 (deferred)

### P1 — Exports (JSON/CSV)

**Scope:** `exports` table and storage; `/r/{release}/exports/{format}` producing release-pinned JSON and CSV per §13.2; `illustrative_*` fields kept separate; the "Download the data behind this view" section of the share dialog (W12, M14) turned on; expired exports added to the cleanup script. How exports are generated is decided here.

**Unit tests:** CSV has explicit bound and inclusivity columns and empty cells for unknown dates; JSON round-trips through M8 schemas; an export stays pinned to its release.

**Flows to add to M47:** download a view as CSV and JSON and check the columns; publish while a download runs and confirm it matches its edition.

### P2 — Reader accounts (MVP 2)

**Scope:** reader sign-up on the existing auth setup; the `readers` and `reader_*` tables (§12.3); `/me/…` routes with no change to public routes; import of cookie progress on first sign-in; cross-device progress, bookmarks with notes, saved comparisons; account deletion removing all reader rows (§12.4). The designs mark this as out of scope for MVP 1, so its screens are designed first.

**Unit tests:** cookie-to-account import maps every record; deletion removes every reader row; public route responses are unchanged.

**Flows to add to M47:** sign up, import local progress, continue on a second device, bookmark, save and reopen a comparison, delete the account.
