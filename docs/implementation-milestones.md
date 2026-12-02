# Implementation milestones

**Source plan:** [`time-weave-plan.md`](../time-weave-plan.md). Section numbers (§) refer to it.
**Rule:** each milestone is one pull request that can be reviewed and merged on its own, leaves `main` deployable, and keeps CI green.
**Testing policy:** every PR ships **unit tests only**, written in Vitest against TypeScript code. There is no database test suite (no pgTAP and no Postgres integration tests): migrations, access rules, and SQL functions are checked by hand on the local Supabase stack against each milestone's acceptance criteria. No Playwright and no browser automation until the app is complete. Browser user flows are listed in [M43](#m43--browser-user-flow-test-catalogue) for a manual pass or a later Playwright suite.
**UI designs:** the UI milestones (M24–M26, M30–M39) follow the existing UI designs for this plan. Each UI PR links the design screens it implements.

## Decisions carried into this plan

| Topic | Decision |
|---|---|
| Stack (§17 open decision) | Next.js (App Router) + TypeScript on Vercel; Supabase for PostgreSQL, Auth, and Storage. Vercel's CDN caches public routes keyed by release (§9.1). |
| Timing engine | Pure TypeScript library with exact `BigInt` arithmetic and no I/O, so the same build runs in the author's browser and in publishing (§4.2). |
| Dates and calendars | One standalone module, `src/lib/calendar`, with no dependencies and no imports from the rest of the app. It holds every calendar plug-in (Gregorian, Julian, Hijri), precision buckets, elapsed-year envelopes, and display labels. Lint rules ban date handling anywhere else. No third-party date library (JS `Date`, Luxon, date-fns, Temporal) fits the range, calendars, and uncertainty the plan needs. |
| Users | One author signs in (with multi-factor sign-in, §13.4). Readers never sign in in MVP 1 and can read everything that is published. |
| Reader progress | Kept in a first-party cookie using the same versioned schema as the MVP 2 reader tables (§12.2). |
| Background jobs | None. Publishing runs inside the request (§4.1). Maintenance is a local `npm run cleanup` script that only the author runs (M40). |
| Exports | Deferred until after M43 (P1). |
| Reader accounts (MVP 2) | Deferred until after M43 (P2). |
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
| M24 | Author workspace shell and entity editor | 3 |
| M25 | Event editor: dates, rules, participants, and sources | 3 |
| M26 | Live checking, readiness, and publish screen | 3 |
| M27 | JSON/CSV import | 3 |
| **Comparison lanes and cross-section (Phase 4)** | | |
| M28 | Public read API: releases, entities, events, comparison, order, unplaced | 4 |
| M29 | Cross-section API | 4 |
| M30 | Public site shell and entity picker | 4 |
| M31 | Shared axis, lanes, lifespans, and period bands | 4 |
| M32 | Timing marks, shared events, and merged mode | 4 |
| M33 | Cross-section cursor and panel | 4 |
| M34 | Unplaced order groups | 4 |
| **Reading, sharing, and polish (Phase 5)** | | |
| M35 | Event and entity pages, sources, explanations, archived links | 5 |
| M36 | Reading paths | 5 |
| M37 | Shareable comparison URLs and slug redirects | 5 |
| M38 | Search across name forms | 5 |
| M39 | Reader progress and bookmarks in cookies | 5 |
| M40 | Attachments, imagery policy, and on-demand cleanup script | 5 |
| **Scale and launch (Phases 6–7)** | | |
| M41 | Density and performance (M41a–M41d) | 6 |
| M42 | Launch readiness (MVP 1) | 7 |
| **Testing** | | |
| M43 | Browser user-flow test catalogue | — |
| **After M43** | | |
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
- Extensions: `btree_gist`, `pgcrypto`, `unaccent`, `pg_trgm` (search, M38).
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
- `entities`, `entity_versions` (names payload, aliases, `is_ongoing`, `honorific_key`, `imagery_policy`), `events`, `event_versions` (`kind`, `display_class`, `place_id`), `participations`, `participation_versions` (`role_key`, `role_label`, `implied_rules_enabled`), `places`, `sources`, `source_links`, `reading_paths`, `reading_path_items`, `workspace_edits`.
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

**Scope:** Zod schemas and types for entities (types, names, ongoing), events (kind, display class), participations, role properties (`exists_during | ends_in_event | begins_in_event | after_end | none`), sources, places, and reading paths. One payload schema per rule kind from §5.8, including age and "N calendar years after" with a required calendar and year-count form. Bounds, bound kinds, normalization state, and the public response shapes from §9.5.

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

**Scope:** derivation chains for each finite bound, naming built-in rules (§8.6); conflict chains; a feasible-assignment checker; possible extent and definite core (§10.4) and their range serialization; a browser bundle of the engine for M26.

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

### M23 — Author sign-in and author API

**Scope:** author sign-in with multi-factor; an author guard on every `/author/*` route; `POST /author/edits`, `GET /author/check`, `POST /author/releases`, `GET /author/operations/{id}`, `GET /author/releases` (§9.5).

**Unit tests:** every author route rejects anonymous and non-author callers; request and response shapes match M8; an edit returns its check status.

**Acceptance criteria**
- [ ] On the preview deployment, only the author can reach author routes; there is no sign-up path.

### M24 — Author workspace shell and entity editor

**Scope:** the author workspace layout per the designs; the entity editor with names following the profile schema, type, summary, honorific, imagery policy, lifespan rules, the ongoing flag, and duplicate suggestions (§7.1).

**Unit tests:** form-to-payload mapping; name validation messages; duplicate suggestions by similar names.

**Acceptance criteria**
- [ ] The author can create and edit an entity, including its birth and death rules.

### M25 — Event editor: dates, rules, participants, and sources

**Scope:** content, kind, display class, place, date entry through the calendar module, before/after with endpoint help text, durations and gaps, age and year-count rules with the form choice (§5.9), participants with roles and the implied-rules toggle, sources, and a plain-language meaning for each rule. Shows every lane and reading path a shared event appears in.

**Unit tests:** payload mapping for every rule kind; the "N years after" control requires a form and calendar; plain-language text for each rule kind.

**Acceptance criteria**
- [ ] Every M8 rule kind can be created, replaced, and removed from the UI.

### M26 — Live checking, readiness, and publish screen

**Scope:** the engine runs in the browser after each save (§7.2): consistent bounds, contradiction chains linked to their rules (including built-in rules), and pending interpretations. Readiness toggles; a publish screen with release notes, progress, and history.

**Unit tests:** status panel states; a contradiction link opens the right rule; the publish button is disabled while a contradiction exists among ready items.

**Acceptance criteria**
- [ ] The author can resolve a seeded contradiction in the editor and publish.

### M27 — JSON/CSV import

**Scope:** `POST /author/imports` and an import screen; files mirror the API schemas; records land as drafts; stable ids and slugs update rather than duplicate (§7.8).

**Unit tests:** valid files import; invalid rows report line-level errors without partial writes; re-importing the same file changes nothing; an updated file creates new versions.

**Acceptance criteria**
- [ ] Phase 3 exit gate: the starter dataset (§11.8) can be imported, checked, and published.

## Comparison lanes and cross-section (Phase 4)

### M28 — Public read API: releases, entities, events, comparison, order, unplaced

**Scope:** `GET /releases/current`, `/r/{release}/entities/{id}`, `/events/{id}`, `/comparison`, `/order`, `/unplaced` (§9.5); release pinning; deduplicated events with separate participations; period bands; release-bound cursors; release-keyed cache headers.

**Unit tests:** a shared event appears once with every participation; adding an entity to the selection leaves other bounds unchanged; fully unbounded events appear only in `/unplaced`; cursor tampering is rejected; no `displayDate` in timing.

**Acceptance criteria**
- [ ] Routes work without a session and only read released data.

### M29 — Cross-section API

**Scope:** `/r/{release}/cross-section?entities=…&at=event:{id}|date:{value}` returning status, age range, roles, office, residence, and era per entity (§9.3), cached per release.

**Unit tests:** the Uḥud fixture response; a date cursor uses calendar windows; a span cursor uses possible/definite semantics.

**Acceptance criteria**
- [ ] Responses match M18 results exactly.

### M30 — Public site shell and entity picker

**Scope:** public layout per the designs; no sign-in prompts anywhere for readers; an entity picker for persons, polities, and groups; display preferences (calendars, lunar/solar ages, honorific form, transliteration or original script); localizable UI strings (English at launch); right-to-left name isolation (§10.9).

**Unit tests:** components render without a session; preference toggles; bidirectional isolation wraps Arabic names.

**Acceptance criteria**
- [ ] Usable at phone and desktop widths on the preview deployment.

### M31 — Shared axis, lanes, lifespans, and period bands

**Scope:** one linear axis for every lane; AH/CE dual labels from the calendar module with the CE legend; lanes with lifespans (open-ended for ongoing entities), phases, tenures, and residences; period background bands, stacked when nested; optional age ruler (§10.1, §10.2).

**Unit tests:** every lane shares one scale function; precision is preserved for far-past dates near the viewport origin; Hijri year labels show their CE span.

**Acceptance criteria**
- [ ] Lanes never use independent scales.

### M32 — Timing marks, shared events, and merged mode

**Scope:** a pure `markFor(resolvedEvent)` model and rendering for every §10.3 row; shared-event indicators with a role label per lane; merged mode with participant badges; selection highlighting every mark of an event; a table view of the same data.

**Unit tests:** `markFor` covers every §10.3 row; clipping adds a continuation flag, never a bound; open and inclusive endpoints differ in shape, not only color; the table matches the rendered events.

**Acceptance criteria**
- [ ] Overlapping bands never imply an order.

### M33 — Cross-section cursor and panel

**Scope:** cursor as a line or band; the panel listing status, age, roles, office, residence, and era per lane in words; the cursor stays attached to an event by id across releases (§10.7).

**Unit tests:** panel text for every status value; an event cursor survives a release change.

**Acceptance criteria**
- [ ] Phase 4 exit gate items that can be checked by unit tests pass.

### M34 — Unplaced order groups

**Scope:** branching order diagram for events with no calendar bounds; disconnected groups labeled "alignment unknown" (§10.6).

**Unit tests:** `A before B`, `A before C` gives two branches; equal rank never reads as simultaneous; inferred paths through unselected events are kept.

**Acceptance criteria**
- [ ] **First private milestone:** the author can see the curated history correctly.

## Reading, sharing, and polish (Phase 5)

### M35 — Event and entity pages, sources, explanations, archived links

**Scope:** public event and entity pages with participants, roles, sources, and navigable explanations; a notice of the author's curation; archived items show a notice or redirect (§7.7).

**Unit tests:** explanation steps link to the right events; an archived duplicate redirects; an archived item without a redirect shows a notice, not a 404.

**Acceptance criteria**
- [ ] Every public page shows its sources.

### M36 — Reading paths

**Scope:** an author editor for paths (ordered events or lifespan endpoints with narrative, readiness) and public path pages with resolved timing (§2.7).

**Unit tests:** path order is editorial and adds no timing; archived items in a path resolve.

**Acceptance criteria**
- [ ] A reader can step through a path from start to end.

### M37 — Shareable comparison URLs and slug redirects

**Scope:** URL state for entities, mode, cursor, zoom, calendars, year type, and optional release (§9.6); old slugs redirect; a retired release falls back to the latest with a notice; featured comparisons from the author.

**Unit tests:** URL encode/decode round-trip; unknown parameters ignored safely; slug redirect mapping; release fallback.

**Acceptance criteria**
- [ ] Opening a shared link reproduces the same comparison.

### M38 — Search across name forms

**Scope:** `/r/{release}/search` across every name form and alias, diacritic-insensitive and transliteration-tolerant (§11.2), with a search box in the site shell.

**Unit tests:** the normalization function maps "Abū Bakr", "Abu Bakr", "al-Siddiq", and "ʿAbd Allāh ibn ʿUthmān" to matching keys; ranking is stable.

**Acceptance criteria**
- [ ] Each Abu Bakr form finds him on the preview deployment.

### M39 — Reader progress and bookmarks in cookies

**Scope:** one versioned first-party cookie using the MVP 2 schema (§12.2–§12.3): progress in reading paths with release id, last-seen comparison URL state, and bookmarks on events, entities, and paths (notes wait for MVP 2). "Continue where you left off". A size cap to stay under the browser cookie limit; functional use only, no tracking.

**Unit tests:** codec round-trip; a corrupt or old-version cookie resets cleanly; the size cap drops the oldest bookmarks; progress still resolves after a new release; archived targets show "no longer available".

**Acceptance criteria**
- [ ] Phase 5 exit gate: a reader follows a path, leaves, and returns to the same event.
- [ ] No reader data reaches the database.

### M40 — Attachments, imagery policy, and on-demand cleanup script

**Scope**
- Upload to a temporary key, verify checksum and metadata, attach through an edit; classification for images on entities whose imagery policy forbids figurative images, checked at publish (§13.1); files served through release-pinned paths.
- `npm run cleanup`: a local script only the author runs with the service-role key in their own `.env`. It is not deployed and never scheduled. It removes unattached temporary uploads past a retention period. It does a dry run by default; `--apply` deletes.

**Unit tests:** object keys ignore filenames; an unverified upload cannot be attached; a figurative image for a prophet blocks publish; cleanup never selects an attached or release-referenced file; a dry run deletes nothing.

**Acceptance criteria**
- [ ] The §14.1 imagery-policy row passes.

## Scale and launch (Phases 6–7)

### M41 — Density and performance

Four PRs, each unit-tested:

- **M41a Benchmarks and budgets:** datasets at the §8.4 planning sizes, including one dominant large group; latency and detail budgets.
- **M41b Query tuning and dense views:** bounded pagination, lane virtualization, aggregation labeled "events that could fall in this period" (non-additive totals).
- **M41c One possible arrangement (optional):** validated joint witness only; omitted if not ready (§8.7).
- **M41d Layout stability:** selection and scroll anchors preserved by event id across releases.

**Acceptance criteria**
- [ ] Measured targets hold; dense views state omitted detail.

### M42 — Launch readiness (MVP 1)

**Scope:** backup and restore runbook with a restore check of a pinned release; release retention, with old-release pruning added to the cleanup script (still run by hand); monitoring of §13.3 metrics; rate limiting on public routes; documented limits; accessibility, right-to-left, and honorific reviews.

**Unit tests:** retention selection never prunes the current release or one inside the retention window; rate-limit helper.

**Acceptance criteria**
- [ ] A restored environment reproduces a pinned release.

---

## M43 — Browser user-flow test catalogue

**Goal:** the flows that must work in a real browser once MVP 1 is built, for a manual pass now and a Playwright suite later. Adds no browser-testing dependency.

**Deliverable:** this catalogue with expected results, plus a recorded manual run (date, build, pass/fail per flow).

### Reader access
1. Visit the site without signing in; every published entity, event, path, and comparison is readable with no sign-in prompt.
2. Readers see no author controls; author URLs refuse them.

### Author: sign-in, entities, and events
3. The author signs in with multi-factor, reloads (still signed in), and signs out. There is no sign-up page.
4. Create a person with birth and death rules; the lifespan appears in the editor with its bounds.
5. Create a polity with founding and end, and a group marked ongoing; the group's band is open and labeled "continues".
6. Enter a Hijri day date; the editor shows the Hijri date with its CE equivalent and the tolerance.
7. Enter "3 AH"; the label reads "3 AH (624–625 CE)".
8. Enter a Julian and a Gregorian date either side of 1582; CE labels follow the legend's convention.
9. Enter a BCE date; it sorts before CE dates with correct labels.
10. Enter "around 1250" with no tolerance; it shows an approximate badge, not a band.
11. Enter a regnal or unsupported date; it saves as pending with the original text.
12. Add "died at 63 lunar years"; the death window widens conservatively and the explanation names the envelope.
13. Choose "N full years after" versus "in the Nth year after"; the resulting bounds differ.
14. Add participants with roles to an event; implied rules appear in the explanation.
15. Turn implied rules off for one participation; its constraint disappears.
16. Add a source to an entity, an event, a participation, and a rule; each shows on public pages.
17. Archive an event used by a rule; the editor lists what blocks it.
18. Undo an edit; the earlier state returns as a new revision.

### Checking and publishing
19. Save a contradictory rule; the save succeeds, the contradiction chain is shown with links, and publishing is disabled.
20. Fix the contradiction; the status turns consistent and publishing is enabled.
21. Mark an event as draft while a ready rule targets it; publishing is blocked with a clear message.
22. Publish with release notes; the public site shows the new release.
23. Click publish twice quickly, or publish from two tabs; exactly one release is created.
24. A reader with the site open during a publish keeps seeing the earlier release until they reload.
25. Import the starter dataset from JSON/CSV; records arrive as drafts. Re-import the same file; nothing duplicates.

### Comparison and cross-section
26. Pick three persons and a polity; each gets a lane on one shared axis.
27. AH labels show above and CE below, with the legend.
28. The Hijra appears in three lanes with different role labels and the same timing.
29. Switch to merged mode; the Hijra appears once with three participant badges.
30. The Meccan and Medinan phases show as background bands; move the Hijra in the editor, republish, and both bands move.
31. An event straddling a phase boundary reads "possibly in" either phase.
32. Place the cross-section cursor at Uḥud; each person shows status, age range, and role in words.
33. A combatant whose birth window overlaps the battle still shows "alive".
34. Switch ages between lunar and solar.
35. Place the cursor at a date and at a span ("during 3 AH"); results use the right semantics.
36. Overlapping bands with an unknown order show "unknown"; a known order shows a connector while the bands stay in place.
37. Select an event; every mark highlights and the panel lists participants, roles, and explanation.
38. Events with no dates appear in the branching order diagram with "Date unknown".
39. Pan and zoom; clipped bands show continuation markers, not new dates.
40. Exact, uncertain, duration, period, and shared states are distinguishable without color.

### Reading, sharing, and progress
41. Follow a reading path, leave part-way, return later; "continue where you left off" opens the same event.
42. Bookmark an event, an entity, and a path; restart the browser; bookmarks remain. Remove one and clear all.
43. Clearing cookies resets progress and bookmarks without errors.
44. Share a comparison link; opening it reproduces entities, mode, cursor, zoom, and calendars.
45. Open an old slug; it redirects to the current page.
46. Open a link to an archived or merged event; a notice or redirect appears, never a missing page.
47. Open a link pinned to a retired release; it falls back to the latest release with a notice.
48. Search "Abu Bakr", "Abū Bakr", "al-Siddiq", and "ʿAbd Allāh ibn ʿUthmān"; each finds Abu Bakr.
49. Explanation steps link through to the events they cite.

### Presentation and attachments
50. Arabic names render correctly in left-to-right text; toggle transliteration and original script.
51. Change the honorific display form; names update everywhere.
52. Navigate the comparison and panels by keyboard only; the table view matches the chart.
53. Use the site at phone width, with large text, and in light and dark appearance.
54. Attach calligraphy to an event about a prophet; it publishes. Attach a figurative image; publishing is blocked.

### Scale (after M41)
55. A dense view shows aggregate buckets labeled "events that could fall in this period".
56. Selection and scroll position survive a republish.
57. "One possible arrangement", if shipped, is clearly labeled illustrative.

**Acceptance criteria**
- [ ] Every flow has written expected results before testing starts.
- [ ] A full manual pass is recorded against a production-like deployment.
- [ ] A later Playwright suite maps one-to-one to these flow numbers.

---

## After M43 (deferred)

### P1 — Exports (JSON/CSV)

**Scope:** `exports` table and storage; `/r/{release}/exports/{format}` producing release-pinned JSON and CSV per §13.2; `illustrative_*` fields kept separate; expired exports added to the cleanup script. How exports are generated (in the request or as a background job) is decided here.

**Unit tests:** CSV has explicit bound and inclusivity columns and empty cells for unknown dates; JSON round-trips through M8 schemas; an export stays pinned to its release.

**Flows to add to M43:** export a comparison as JSON and CSV and check the columns; publish while an export runs and confirm it matches its release.

### P2 — Reader accounts (MVP 2)

**Scope:** reader sign-up on the existing auth setup; the `readers` and `reader_*` tables (§12.3); `/me/…` routes with no change to public routes; import of cookie progress on first sign-in; cross-device progress, bookmarks with notes, saved comparisons; account deletion removing all reader rows (§12.4).

**Unit tests:** cookie-to-account import maps every record; deletion removes every reader row; public route responses are unchanged.

**Flows to add to M43:** sign up, import local progress, continue on a second device, save and reopen a comparison, delete the account.
