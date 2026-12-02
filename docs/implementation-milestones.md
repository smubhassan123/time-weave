# Implementation milestones

**Source spec:** [`timeline-platform-plan.md`](../timeline-platform-plan.md) (the revised plan). Section numbers below (§) refer to it.
**Rule:** each milestone is one pull request that can be reviewed and merged on its own, leaves `main` deployable, and keeps CI green.
**Testing policy:** every PR ships **unit tests only**, written in Vitest against TypeScript code. There is no database test suite (no pgTAP or integration tests against Postgres): migrations, RLS, and SQL functions are checked by hand on the local Supabase stack against each milestone's acceptance criteria, and logic that can live in TypeScript does. No Playwright, no browser automation, and no end-to-end suite until the app is complete. Browser user flows are listed in [Milestone 33](#m33--browser-user-flow-test-catalogue) for manual testing or a later Playwright PR.

## Stack assumptions

These are proposed in M1 and confirmed in its review. Later milestones assume them.

| Concern | Choice | Why |
|---|---|---|
| App + API | Next.js (App Router) + TypeScript, deployed on Vercel | One deployable for UI and API routes (§3); no separate worker for now |
| System of record | Supabase PostgreSQL (`numeric`, `numrange`, GiST indexes) | §6 relies on Postgres range types |
| Access (MVP) | Anyone can read everything without signing in. Editing needs sign-in through Supabase Auth, for a single editor account; public sign-ups are disabled. RLS allows anonymous reads of published data and writes only by the editor | MVP has one editor and public readers; reader accounts and multi-user spaces come later (P2) |
| Reader state | First-party cookies hold each visitor's reading checkpoint and bookmarks; nothing about readers is stored on the server | No reader accounts in the MVP |
| Dates and calendars | One standalone module, `src/lib/calendar`, with no dependencies. It owns every date and calendar rule: conversion, BCE, precision windows, parsing, and display labels. Everything else imports it | Reusable by the engine, API, UI, and scripts; no date library fits (§4.1) |
| Object storage | Supabase Storage (bucket readable by anyone for attached files, editor-only uploads) | §11.1 attachments |
| Timing engine | Pure TypeScript module (`src/lib/timing`), exact arithmetic on `BigInt` rationals | Runs in API routes; no floating point (§4.1) |
| Background jobs | None for now. Edits are validated and published inside the request and recorded in an `operations` table; an edit over the configured size limit is rejected with a limit message. Maintenance runs on demand through a local `npm run cleanup` script (M31). The outbox and a job worker arrive with exports, after M33 | Nothing before exports needs work outside a request, and no scheduled jobs means nothing to run or monitor |
| Validation | Zod schemas shared by API and client | §5.4 "typed API schemas and write-time validation are mandatory" |
| Unit tests | Vitest + fast-check (property tests) | Matches the unit-only policy; SQL objects are verified by hand per milestone |
| Code quality | ESLint (flat config, `typescript-eslint` strict + type-checked, Next.js, import ordering, boundary rules) + Prettier, enforced in CI and on commit | Consistent, clean code from the first PR |
| CI | GitHub Actions: format check, lint, typecheck, Vitest | Every PR gated |

## Overview

| # | Milestone | Spec phase | Depends on |
|---|---|---|---|
| **Foundation** | | | |
| M1 | Architecture and database schema decisions (ADRs) | 0 | — |
| M2 | Repository scaffold, ESLint + Prettier rules, and CI | — | M1 |
| M3 | Supabase project setup and local dev stack | 2 | M2 |
| M4 | Vercel project setup and environment wiring | — | M3 |
| M5 | Migration: default space, editor role, and public read access | 2 | M3 |
| M6 | Migration: events, timelines, views | 2 | M5 |
| M7 | Migration: timing rules, change sets, snapshots, results | 2 | M6 |
| M8 | Generated DB types and data-access layer | 2 | M7 |
| **Contracts (Phase 0)** | | | |
| M9 | Domain types and API schemas | 0 | M2 |
| M10 | Reusable calendar and date module | 0–1 | M2 |
| M11 | Acceptance fixtures | 0 | M9, M10 |
| **Timing engine (Phase 1)** | | | |
| M12 | Exact arithmetic and strict weights | 1 | M2 |
| M13 | Rule compiler and group discovery | 1 | M9, M12 |
| M14 | Reference solver with strictness | 1 | M13 |
| M15 | Explanations, witness, rule checker, order queries | 1 | M14 |
| M16 | Possible extent, definite core, range serialization | 1 | M14 |
| **Publication (Phase 2)** | | | |
| M17 | Change-set service and component reuse | 2 | M8, M15, M16 |
| M18 | Atomic publish function and rebase | 2 | M17 |
| M19 | Operations and size limits | 2 | M18 |
| **API (Phase 3)** | | | |
| M20 | Editor sign-in and public read access | 3 | M5, M4 |
| M21 | Change-set, operation, and event-timing endpoints | 3 | M19, M20 |
| M22 | Timelines, memberships, and views endpoints | 3 | M21 |
| M23 | View query, unplaced query, and order query | 3 | M22 |
| **UI (Phase 4) — first usable milestone at M29** | | | |
| M24 | App shell, public browsing, editor sign-in, timeline pages | 4 | M20, M22 |
| M25 | Event and timing-rule editor | 4 | M21, M24 |
| M26 | Calendar axis and lanes | 4 | M23, M24 |
| M27 | Timing marks | 4 | M26 |
| M28 | Merged mode, selection panel, explanations, accessible table | 4 | M27, M15 |
| M29 | Unplaced order groups | 4 | M27 |
| M30 | Reading checkpoints and bookmarks (cookies) | — | M28, M29 |
| **Phase 5–7** | | | |
| M31 | Attachments and on-demand cleanup script | 5 | M21 |
| M32 | Scale, density, and hardening (split into M32a–M32d) | 6–7 | M29 |
| **Testing** | | | |
| M33 | Browser user-flow test catalogue | — | all |
| **After M33** | | | |
| P1 | Exports (JSON/CSV), outbox, and job worker | 5 | M33 |
| P2 | Reader accounts and multi-user spaces | 3 | M33 |

---

## Foundation

### M1 — Architecture and database schema decisions (ADRs)

**Goal:** settle the decisions everything else depends on, in writing, before any migration exists. Documentation-only PR.

**Scope**
- `docs/adr/0001-stack.md`: the stack table above, including the decision to run no background jobs or scheduled tasks before P1, and the on-demand cleanup script.
- `docs/adr/0002-database-schema.md`: the complete table list with columns, types, keys, foreign keys, check constraints, and indexes, covering every artifact in §5.1, §5.4, §6.1, and §11.1, plus tables the spec implies but does not name:
  - `history_spaces` with a single seeded row for the MVP. Every content table still carries `history_space_id`, so multi-user spaces (P2) need no schema rewrite.
  - `editors (user_id)`: the account(s) allowed to edit. One row in the MVP, added by hand. `space_members` and roles are deferred to P2.
  - `space_heads (space_id, published_snapshot_id, generation)` as the single publication pointer that §7.3 step 8 locks.
  - `operations (id, space_id, kind, status, idempotency_key, error, result)` for §7.2 states and §9.2 `GET /operations/{id}`.
  - `timing_rules (id, history_space_id)` as stable rule identity next to `timing_rule_versions`.
  - `snapshot_timeline_versions` or equivalent so a snapshot can pin membership revisions (§9.1).
- `docs/adr/0003-coordinates-and-ranges.md`: seconds from a declared epoch as `numeric`, decimal strings at the API boundary, `numrange` with explicit inclusivity, `null` only for unbounded, rejection of non-finite values (§4.1, §4.5, §6.2).
- `docs/adr/0004-access-model.md`: anonymous `select` on published content and results; drafts (`change_sets`, `operations`, unpublished candidates) and every write limited to `is_editor()`; service role only in server code and the local cleanup script. Notes how P2 replaces `is_editor()` with per-space membership.
- `docs/adr/0005-testing.md`: the unit-only policy from this document.

**Unit tests:** none (no code).

**Acceptance criteria**
- [ ] Every row in §5.1 maps to a named table, object-storage prefix, or "memory only".
- [ ] Every table has a primary key, owning `history_space_id` (or a documented reason it has none), and an RLS policy sketch.
- [ ] No column stores a guessed or display date; `timeline_memberships` has no date column (§5.2).
- [ ] Open questions are listed explicitly with a default chosen for each.
- [ ] Reviewed and approved by the project owner.

### M2 — Repository scaffold, ESLint + Prettier rules, and CI

**Goal:** an empty but working Next.js app with the test and lint toolchain.

**Scope**
- Next.js App Router + TypeScript (`strict`, plus `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`), path aliases.
- **Prettier:** committed `.prettierrc` (e.g. single quotes, trailing commas, 100-column width), `.prettierignore` (build output, generated DB types, lockfile), and `prettier-plugin-tailwindcss` if Tailwind is adopted.
- **ESLint** (flat `eslint.config.mjs`), with `eslint-config-prettier` so formatting is left to Prettier:
  - `typescript-eslint` `strict-type-checked` and `stylistic-type-checked` presets.
  - `next/core-web-vitals`, `react-hooks`, `jsx-a11y` (accessibility matters for §10.7).
  - `import` ordering and no cycles, no unused imports or variables, no default exports outside Next.js route files.
  - `no-console` (allow `warn`/`error`), `eqeqeq`, `curly`, `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`.
  - `no-restricted-imports` boundaries: `src/lib/timing` imports nothing from Next.js, Supabase, `src/app`, or `src/lib/server`; client components cannot import `src/lib/server`.
  - `no-restricted-syntax` in `src/lib/timing` banning `parseFloat`, `Number(...)`, and `Math.*` so engine arithmetic stays exact (§4.1).
  - `src/lib/calendar` may import nothing from the rest of the app. Outside it, `Date`, `Intl.DateTimeFormat`, and date libraries are banned except for audit timestamps in `src/lib/server`, so every calendar rule lives in one place.
  - Zero warnings allowed in CI (`--max-warnings=0`).
- npm scripts: `format`, `format:check`, `lint`, `lint:fix`, `typecheck`, `test`.
- Pre-commit hook (Husky + lint-staged) running Prettier and ESLint `--fix` on staged files.
- `.editorconfig` and a recommended-extensions file for VS Code (ESLint, Prettier, format on save).
- Directory layout: `src/app` (routes), `src/lib/calendar` (date and calendar rules, imports nothing else in the app), `src/lib/timing` (engine, no framework imports), `src/lib/domain` (types/schemas), `src/lib/server` (DB and services), `supabase/` (later).
- Vitest + fast-check configured; coverage reporter.
- GitHub Actions workflow: install, `format:check`, `lint`, `typecheck`, `vitest run`.
- `README.md` with setup commands.

**Unit tests**
- A smoke test proving Vitest and fast-check run.
- Lint-rule tests (ESLint `RuleTester` or linting small fixture files) proving the boundary and exact-arithmetic rules fire: an engine file importing `next` or using `parseFloat` fails lint.

**Acceptance criteria**
- [ ] `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm test` pass locally and in CI with zero warnings.
- [ ] A deliberately misformatted or rule-breaking commit is fixed or blocked by the pre-commit hook, and fails CI if pushed with `--no-verify`.
- [ ] `npm run dev` serves a placeholder page.
- [ ] CI runs on every pull request.

### M3 — Supabase project setup and local dev stack

**Goal:** a hosted Supabase project and a reproducible local one, with migrations tracked in the repo.

**Scope**
- Create the Supabase project (one project for now; staging/production split is decided in M32d). Record region and project ref in the README, not keys.
- `supabase init`; commit `supabase/config.toml`; link the project.
- Auth settings: email sign-in on, public sign-ups off (the editor account is created by hand).
- Enable extensions needed later: `btree_gist`, `pgcrypto` (UUIDs).
- First migration: extensions only.
- Private storage bucket `attachments` declared in config/migration (no policies yet beyond deny-all).
- `.env.example` with `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

**Unit tests**
- Vitest: an env-config module (Zod) that fails fast with a clear message when a required variable is missing or malformed.

**Acceptance criteria**
- [ ] `supabase start` and `supabase db reset` work from a fresh clone.
- [ ] `supabase db push` applied the extensions migration to the hosted project.
- [ ] Extensions exist and the bucket is private (checked in Supabase Studio or `psql`).
- [ ] No secret is committed.
- [ ] The sign-up endpoint rejects new accounts.

### M4 — Vercel project setup and environment wiring

**Goal:** every PR gets a preview deployment that can reach Supabase.

**Scope**
- Create the Vercel project linked to the GitHub repo; production branch `main`; preview deployments for PRs.
- Environment variables for Production and Preview from `.env.example`.
- Supabase server and browser client factories (`@supabase/ssr`), cookie handling in middleware.
- `GET /api/health` returning app version and a trivial DB round-trip status (no data exposed).

**Unit tests**
- Client factories choose the anon key in the browser and never expose the service-role key to client bundles (test the module's exported surface).
- Health handler returns `ok` with a stubbed DB and `degraded` when the DB call fails.

**Acceptance criteria**
- [ ] A PR preview URL serves the placeholder page and `/api/health` reports `ok`.
- [ ] `main` deploys to production automatically.
- [ ] The service-role key is configured only as a server-side variable.

### M5 — Migration: default space, editor role, and public read access

**Goal:** the MVP access model: everyone reads, one editor writes (§11.3, simplified).

**Scope**
- Tables: `history_spaces` with one seeded default space; `editors (user_id)`; `space_heads` (publication pointer, nullable until the first publish).
- SQL function `is_editor()` checking `auth.uid()` against `editors`.
- RLS: anyone (including `anon`) may read `history_spaces` and `space_heads`; only the service role can change `editors`; nobody can create another space yet.
- README step for adding the editor: create the user in Supabase Auth, then insert their id into `editors`.

**Unit tests:** none; this PR is SQL only.

**Acceptance criteria** (checked by hand on the local stack, with the SQL used recorded in the PR description)
- [ ] Migration applies cleanly on an empty DB and on the hosted project.
- [ ] Exactly one space exists after migration.
- [ ] An anonymous request can read the space and its pointer but cannot write.
- [ ] A signed-in user who is not in `editors` cannot write; the editor can.
- [ ] `editors` cannot be changed through the public API.

### M6 — Migration: events, timelines, views

**Goal:** authoritative identity and content tables (§5.2, §5.4).

**Scope**
- `events`, `event_versions` (immutable; `kind in ('momentary','duration')`), `timelines`, `timeline_versions`, `timeline_memberships (timeline_id, timeline_revision, event_id)` with contextual overrides and editorial order, `views`, `view_timelines`.
- Indexes from §6.3: memberships by `(timeline_id, timeline_revision)` and by `event_id`.
- Immutability: triggers reject `UPDATE`/`DELETE` on version tables.
- RLS: anyone may `select`; only `is_editor()` may insert.

**Unit tests:** none; this PR is SQL only.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] Migration applies cleanly.
- [ ] Version rows cannot be updated or deleted.
- [ ] Membership is unique on `(timeline_id, timeline_revision, event_id)`.
- [ ] A membership cannot reference an event from another space (initially: same space only).
- [ ] `timeline_memberships` has no date/time column.
- [ ] Anonymous requests can read these tables but cannot write; only the editor can write.
- [ ] Archiving is modeled as a new `event_versions` row with `is_archived`, not a delete.

### M7 — Migration: timing rules, change sets, snapshots, results

**Goal:** the publication and derived-result tables (§5.3, §5.4, §6.1).

**Scope**
- `timing_rules`, `timing_rule_versions` (kind enum, `definition jsonb`, source fields, normalization state).
- `change_sets` (idempotency key unique per space, expected parent snapshot, status).
- `graph_snapshots`, `snapshot_events`, `snapshot_rules`, `snapshot_timeline_versions`, `snapshot_components`.
- `component_results`, `resolved_events` exactly as §6.1, `bound_explanations`.
- `operations`.
- GiST indexes on `possible_extent` and `start_window`; rule lookup by both endpoint events (§6.3).
- Check: `numeric` columns reject `NaN` and infinities.
- RLS: published snapshots, results, explanations, and rule versions readable by anyone; `change_sets` and `operations` readable and writable only by the editor.

**Unit tests:** none; this PR is SQL only.

**Acceptance criteria** (checked by hand on the local stack)
- [ ] Every table in ADR 0002 now exists.
- [ ] RLS is enabled on every table (`pg_tables.rowsecurity`).
- [ ] An anonymous request cannot read `change_sets` or `operations`.
- [ ] `numrange(100,100,'[]')` stores and overlaps a viewport containing 100 (§12.1 exact dates).
- [ ] Empty `start_window`, `end_window`, or `possible_extent` is rejected, as are unknown bound kinds.
- [ ] `component_results` is unique on `(space, input_hash, versions)`; `change_sets` idempotency keys are unique per space.
- [ ] A `snapshot_components` row cannot reference a component from another space.

### M8 — Generated DB types and data-access layer

**Goal:** a typed boundary between Postgres and the domain.

**Scope**
- `npm run db:types` script wrapping `supabase gen types typescript`; committed types, regenerated in every PR that changes a migration.
- Repository modules in `src/lib/server/repo/*` for spaces, events, timelines, rules, snapshots, results.
- Codecs: `numrange` text ⇄ `Bound` objects, `numeric` ⇄ decimal strings.

**Unit tests (Vitest)**
- Range codec round-trips every inclusivity combination, singletons, and `null` bounds; rejects `empty` where forbidden.
- Decimal codec rejects `NaN`, `Infinity`, exponent forms if disallowed, and preserves large values exactly.
- Repositories build the expected queries against a mocked Supabase client.

**Acceptance criteria**
- [ ] Generated types match the migrations at the time of merge.
- [ ] No module outside `src/lib/server` imports the Supabase client directly.

## Contracts (Phase 0)

### M9 — Domain types and API schemas

**Goal:** one versioned vocabulary for rules and bounds (§4.2, §4.3, §4.5, §5.4).

**Scope**
- Zod schemas and TS types: `EventKind`, `Endpoint`, `Bound`, `BoundKind`, `TimingStatus`, `NormalizationState`.
- One payload schema per rule kind: occurrence window, endpoint window, endpoint order (strict/non-strict, endpoint choice), elapsed gap, duration, equality, containment. `definition_schema_version` field.
- Elapsed units limited to seconds/minutes/hours/days; months/years rejected with a clear error (§4.3).
- "Strictly during" rejected as unsupported (§4.3).
- Response schemas for view query, event timing, order query (§9.2) — types only.

**Unit tests**
- Each rule kind accepts a valid example and rejects missing endpoints, wrong endpoint choices, and non-finite constants.
- `Bound` rejects `Infinity`, epoch-zero placeholders are just numbers (no special meaning), `null` means unbounded.
- "X after Y" normalizes to `Y.end < X.start`.
- Month/year gaps and strictly-during are rejected.

**Acceptance criteria**
- [ ] Every row of the §4.3 table has a schema or an explicit rejection.
- [ ] Schemas are importable from both server and client code.

### M10 — Reusable calendar and date module

**Goal:** every date and calendar rule in one standalone, independently verified module (§4.1), reused by the engine, API, UI, and scripts.

**Scope**
- `src/lib/calendar` with a single public entry point (`index.ts`) and a short README describing its API. No dependencies, no framework imports, nothing imported from the rest of the app, so it could later move into its own package unchanged.
- Gregorian and Julian civil date ⇄ day number (Hinnant algorithms), astronomical years, BCE/CE formatting (year 0 = 1 BCE).
- Precision buckets: day, month, year → half-open windows `[start, next)`; exact instant → `[t,t]`.
- Known UTC offset for modern timestamps; date-only input requires a declared convention, else `normalization_state = pending`.
- "Around 1250" → approximate label, no bounds. Unknown calendars/regnal/unsupported EDTF → saved as text, pending.
- Inclusive "ends on 5 March" converts to the exclusive end of that day (§4.2).
- Versioned policy id, e.g. `civil-axis-v1`.
- Parsing of the editor's date input (precision, calendar, era) into a typed result, and display helpers used everywhere: "In 1250", "Sometime between …", "Before …", BCE/CE labels, and axis tick labels for any scale (used by M26).
- Later milestones add date rules here, never inline in other modules (enforced by the M2 lint rule).

**Unit tests**
- Oracle table of known Julian Day Numbers (independent source, committed as fixture) across BCE, year 0, leap years (1900, 2000, Julian 1500), Gregorian switch dates.
- Invalid dates rejected (Feb 30, Gregorian Feb 29 1900).
- Property: conversion is monotonic; Julian↔Gregorian agree on the same day number.
- Year-only input yields the whole year window, never a singleton (§12.1 precision).
- Unsupported calendar yields pending with original text retained.
- Display labels for each precision and for BCE years; parse → format round-trips for supported inputs.

**Acceptance criteria**
- [ ] Oracle fixtures come from a source other than the implementation, documented in the test file.
- [ ] No code path converts unknown input into numeric bounds.
- [ ] The module has no imports from outside itself, and its public API is documented.

### M11 — Acceptance fixtures

**Goal:** the §2 worked example and §12.1 matrix as data that later milestones run against.

**Scope**
- `fixtures/timing/*.json`: each with input events, rules, and expected outcome (consistent/inconsistent, expected bounds and bound kinds, expected order answers).
- Cases: worked example, same-day order, strict contradiction, floating cycle, non-strict cycle, gap contradiction, containment grouping, open bounds, partial anchoring on a branch, rule replacement, rule removal splitting groups, entirely undated branches.
- A fixture loader validated by M9 schemas.

**Unit tests**
- Every fixture parses against the schemas.
- Every fixture names the §12.1 row it covers; a test fails if a matrix row has no fixture (except UI/DB rows, which are tagged with their milestone).

**Acceptance criteria**
- [ ] Every accepted input type has an explicit expected meaning; every unsupported input has a saved/pending/rejected expectation (Phase 0 exit gate).

## Timing engine (Phase 1)

### M12 — Exact arithmetic and strict weights

**Goal:** the numeric core that makes strictness exact (§4.4).

**Scope**
- `Decimal`/`Rational` on `BigInt`: parse decimal strings, add, negate, compare, format.
- `Weight = { value: Rational, strict: boolean } | +∞` with path addition (strict if any part strict) and ordering (`(v, strict) < (v, non-strict)`).

**Unit tests**
- Property tests: addition associative/commutative, comparison total and consistent with subtraction.
- Strictness propagation: `(0,strict) + (0,non-strict) = (0,strict)`; zero-sum cycle with a strict edge is negative.
- Parsing rejects `NaN`, `Infinity`, empty strings; round-trips large and fractional values.

**Acceptance criteria**
- [ ] No `number` arithmetic inside the engine (lint rule or grep test).

### M13 — Rule compiler and group discovery

**Goal:** user rules → primitive difference constraints; correct connected groups (§8.2).

**Scope**
- Compile each rule kind into `(from, to, Weight, sourceRuleVersionId)` edges; each user rule may yield several.
- Built-in named rules: momentary `start = end`, duration `start < end`, duration min/max.
- Date windows compile to edges against a per-group origin.
- Union-find over all event-to-event constraints, excluding the calendar origin.

**Unit tests**
- Table tests for each §4.3 row: expected edges and strictness.
- `lo <= B − A <= hi` yields `A→B: hi` and `B→A: −lo` with correct strictness.
- Containment alone joins two events into one group (§12.1).
- Two dated events with no relation are in separate groups.
- Built-in rules carry distinguishable ids for explanations.

**Acceptance criteria**
- [ ] Every rule kind from M9 compiles or is rejected with a typed error.

### M14 — Reference solver with strictness

**Goal:** the small exact oracle solver (§8.1, §8.3 steps 1, 4, 5).

**Scope**
- Strictness-aware all-pairs closure per group with a per-group origin.
- Consistency check over **all** points (no reachability shortcut).
- Endpoint windows from distances to/from origin with inclusive/exclusive flags; bound kinds `exact | bounded | lower_only | upper_only | unbounded`.
- On inconsistency: return the incompatible rule-version set and no windows.

**Unit tests**
- All engine-level §12.1 fixtures from M11 pass.
- Property tests (fast-check): input-order independence; adding a constraint only narrows windows; redundant rules change nothing.
- Closed integer oracle: for small random closed networks, compare against exhaustive enumeration.
- Strict cases checked against hand-proven fixtures (not an integer grid, per §12.2).

**Acceptance criteria**
- [ ] Phase 1 exit gate: undated cycles and same-day order pass; no windows after inconsistency.

### M15 — Explanations, witness, rule checker, order queries

**Goal:** make every bound and conflict explainable, and answer pairwise order (§8.4, §8.5, §9.3).

**Scope**
- Predecessor tracking → derivation chains of rule versions for each finite bound.
- Conflict witness as an actual incompatible chain.
- Feasible assignment generator (strict-aware) and an independent rule checker that verifies any assignment against all active rules.
- Pairwise order for momentary events: `before | after | same_time | unknown`; endpoint relations for durations.

**Unit tests**
- Worked example: X's lower-bound explanation cites "A1 at day 0" and "A1 before X"; Y's cites "B1 at day 20" and "B1 before Y"; both upper bounds cite the shared meeting (§8.4).
- X and Y order is `unknown`; after adding X-before-Y it is `before` even with overlapping windows.
- Every generated witness passes the checker, including `0 <= X < Y <= 1` (§8.5).
- The checker rejects a midpoint assignment that violates a strict rule.
- Conflict witness rules, when solved alone, are inconsistent.

**Acceptance criteria**
- [ ] Explanations reference immutable rule-version ids, not text.

### M16 — Possible extent, definite core, range serialization

**Goal:** the §10.3 formulas and storage-ready ranges.

**Scope**
- `possibleExtent` and `definiteCore` for durations with exact inclusivity rules; momentary uses the occurrence window.
- Serialize results to `numrange` literals and API `Bound` JSON.

**Unit tests**
- `s_hi > e_lo` → empty core; equality → one-instant core only when flags allow; unbounded ends → no core, open extent.
- Finite extent upper bound always exclusive; lower bound inclusive only if attainable.
- Serialized ranges equal the §6.2 examples.

**Acceptance criteria**
- [ ] Every case in §10.3 has a test.

## Publication (Phase 2)

### M17 — Change-set service and component reuse

**Goal:** steps 1–7 of §7.3 as a service, independent of HTTP.

**Scope**
- Accept a change set (idempotency key, expected snapshot), check that the caller is the editor, validate.
- Materialize candidate versions; find affected old groups; regroup over their union (merge on new cross-group edge, split on removal).
- Normalize → compile → solve affected groups; reuse unchanged component results by input hash (hash excludes titles, bodies, memberships).
- Membership-only and content-only edits skip solving (§7.4).

**Unit tests** (in-memory repository fakes)
- Content-only edit reuses every component result.
- Replacing a date leaves exactly one active rule for it (§12.1 edit replacement).
- Removing a bridge rule splits a group and recomputes both (§12.1 rule removal).
- Adding a cross-group rule merges groups.
- Same idempotency key returns the same operation.
- An edit from anyone but the editor is rejected before any work.

**Acceptance criteria**
- [ ] The service never writes to the publication pointer (that is M18).

### M18 — Atomic publish function and rebase

**Goal:** step 8–9 of §7.3; readers only ever see a complete snapshot.

**Scope**
- SQL function `publish_snapshot(space_id, expected_parent_id, candidate_id)` that locks `space_heads`, checks the parent, validates manifest completeness (one component per active event, no foreign-space component), and advances the pointer in one transaction.
- Service handles `RebaseRequired` by rebuilding on the new parent and revalidating.
- §7.2 state machine as a pure transition function.

**Unit tests**
- State machine allows only §7.2 transitions; rebase path revalidates instead of republishing stale validation.

**Acceptance criteria**
- [ ] Checked by hand on the local stack: a stale parent is rejected; an incomplete manifest is rejected; success advances the generation by one; failure leaves the pointer unchanged.
- [ ] Phase 2 exit gate: no mixed snapshot, stale candidate cannot overwrite, failed edit leaves last valid history intact.

### M19 — Operations and size limits

**Goal:** record the status of every edit and bound the work one request can do (§7.2, §11.4). No background processing.

**Scope**
- Each change set creates an `operations` row that moves through the §7.2 states inside the same request: validated, solved, and published (or invalid/failed) before the response returns.
- Configurable limits on points, edges, and rules per affected group. An edit over the limit becomes `failed` with a limit reason, never guessed bounds (§1.2 rule 12), and the previous snapshot stays published.
- Asynchronous operations for large edits are deferred; the `operations` table keeps the same shape so they can be added later without an API change.

**Unit tests**
- A successful edit leaves its operation `published` with the new snapshot id.
- A contradictory edit leaves it `invalid` with the conflict rule ids.
- A limit breach produces `failed` with a resource reason, distinct from `invalid`, and does not call the publish function.
- An unexpected solver error produces `failed`, not `invalid`.

**Acceptance criteria**
- [ ] On the preview deployment, a small edit publishes within one request and its operation shows `published`.

## API (Phase 3)

### M20 — Editor sign-in and public read access

**Scope**
- Editor sign-in and sign-out through Supabase Auth (email magic link or password; sign-ups stay disabled), session middleware.
- A `requireEditor()` guard used by every write route; read routes need no session or cookie.
- No spaces API and no invites in the MVP; all requests use the default space.

**Unit tests:** write routes reject anonymous callers and signed-in non-editors; read routes succeed without a session; the guard accepts the editor; there is no sign-up route.

**Acceptance criteria**
- [ ] On the preview deployment, an anonymous visitor can call read endpoints and gets a clear error on write endpoints.
- [ ] The editor can sign in, write, and sign out.

### M21 — Change-set, operation, and event-timing endpoints

**Scope:** `POST /change-sets`, `GET /operations/{id}`, `GET /events/{id}/timing?snapshot=` with bounds, bound kinds, status, and explanation ids (§9.2).

**Unit tests:** request/response schemas; invalid edit returns the conflict chain and leaves the published snapshot id unchanged; idempotent resubmission; timing response contains no `displayDate`.

**Acceptance criteria**
- [ ] Response shapes match M9 schemas exactly.

### M22 — Timelines, memberships, and views endpoints

**Scope:** `POST /timelines`, `POST /timelines/{id}/memberships` (existing or new event), `POST /views`, `GET /views/{id}`; membership changes create timeline revisions without solving. Writes are editor-only; saved views are created by the editor and readable by everyone (readers keep their own place with cookie bookmarks, M30).

**Unit tests:** adding an existing event references its id (no duplicate event); removing membership never touches rules; views store no dates; "latest" resolves to explicit revisions.

**Acceptance criteria**
- [ ] Two timelines can share one event id.

### M23 — View query, unplaced query, and order query

**Scope:** `POST /view-query` (lanes and merged modes), separate unplaced projection, `POST /order-query`; snapshot vector pinning, deduplication before pagination, opaque cursor bound to selection/revisions/snapshots/filters (§9.1, §9.4).

**Unit tests:** cursor encode/decode and tamper rejection; deduplication of shared events; deterministic ordering with id tie-break; possible vs definite filters differ for an uncertain duration with empty core (§12.1 query occupancy); adding a timeline to the selection does not change existing bounds; fully unbounded events appear only in the unplaced projection.

**Acceptance criteria**
- [ ] Phase 3 exit gate, checked by a unit test with repository fakes: two timelines, shared event, timing edit, consistent bounds in both.

## UI (Phase 4)

### M24 — App shell, public browsing, editor sign-in, timeline pages

**Scope:** layout and navigation; timeline list and timeline pages readable without signing in; an editor sign-in page reachable from a small link (no sign-up); edit controls (create timeline, add an existing event to a timeline) shown only to the signed-in editor.

**Unit tests:** component tests (Vitest + Testing Library, jsdom) for forms and validation messages; edit controls hidden without an editor session; no browser automation.

**Acceptance criteria**
- [ ] Usable on the preview deployment at phone and desktop widths.
- [ ] An anonymous visitor never sees a sign-in prompt while reading.

### M25 — Event and timing-rule editor

**Scope:** editor-only; event content, kind, Date (precision + calendar + convention, parsed and labeled by the M10 calendar module), Before/After with endpoint help text (§4.3), optional Duration and gap; citation; affected-timelines notice before save (§7.1); pending, invalid (conflict chain), and failed states.

**Unit tests:** form → change-set payload mapping for each rule kind; "before" help text explains end-to-start for durations; invalid response renders the chain and keeps last published timing.

**Acceptance criteria**
- [ ] Every rule kind supported in M9 can be created and replaced from the UI.

### M26 — Calendar axis and lanes

**Scope:** shared linear axis for all lanes; date→pixel via exact origin subtraction then float (§4.1); tick generation across scales including BCE labels, using the M10 calendar module for all date maths and labels; lane ordering from the view.

**Unit tests:** every lane gets the identical scale function; tick labels around 1 BCE/1 CE; no precision loss for far-past dates near a viewport origin; zoom/pan math.

**Acceptance criteria**
- [ ] Lanes never use independent scales.

### M27 — Timing marks

**Scope:** pure `markFor(resolvedEvent)` model plus SVG rendering for point, bucket, bounded band, open-ended bands, duration extent and core, unplaced redirect, approximate badge, pending indicator, continuation indicator at viewport edges (§10.1, §10.2).

**Unit tests:** `markFor` covers every row of §10.2; clipping produces a continuation flag, never a new bound; open vs inclusive endpoints produce distinct shapes, not just colors; accessible text present for each mark.

**Acceptance criteria**
- [ ] No mark encodes probability or a midpoint as a date.

### M28 — Merged mode, selection panel, explanations, accessible table

**Scope:** merged history with timeline badges on shared events; selection panel showing full band, bounding rules and explanations; pairwise order on selection; keyboard selection; table projection of the same data (§10.4, §10.7).

**Unit tests:** shared event renders once in merged mode with all badges; selecting X shows its rules; order label reads "unknown" vs "before"; table rows equal rendered events.

**Acceptance criteria**
- [ ] Overlapping X/Y bands never show an implied order.

### M29 — Unplaced order groups

**Scope:** branching DAG layout (transitive reduction, layered ranks) for fully unbounded groups; disconnected groups separated and labeled "relative alignment unknown" (§10.5).

**Unit tests:** `A before B`, `A before C` yields two branches; rank equality never labeled simultaneous; inferred path through a nonselected authorized event is retained.

**Acceptance criteria**
- [ ] **First usable milestone:** users can create and compare timelines with correct handling of uncertainty.

### M30 — Reading checkpoints and bookmarks (cookies)

**Goal:** let anonymous readers pick up where they left off and keep bookmarks, with no account and nothing stored on the server.

**Scope**
- One first-party cookie (for example `tw_reader`), versioned, `SameSite=Lax`, one-year expiry, readable on the server for first render and in the browser.
- **Checkpoint:** last timeline or view, visible date range (decimal strings, as the API uses), and selected event id, updated as the reader moves (debounced). A "Continue where you left off" prompt on return.
- **Bookmarks:** a list of event ids with the timeline they were saved from, a bookmarks panel, remove and clear-all actions.
- Size cap so the cookie stays under the 4 KB browser limit (for example 50 bookmarks, oldest dropped first with a notice).
- Bookmarks to archived or missing events show "no longer available".
- Functional cookie only: no analytics or tracking. P2 moves this data into reader accounts when they exist.

**Unit tests**
- Cookie codec round-trips checkpoints and bookmarks; a corrupt or old-version cookie resets cleanly instead of throwing.
- The size cap drops the oldest bookmarks and keeps the encoded cookie under the limit.
- Restoring a checkpoint whose timeline or event no longer exists falls back to the timeline list.
- Missing bookmarked events are flagged, not removed silently.

**Acceptance criteria**
- [ ] On the preview deployment, an anonymous reader resumes at the same place after closing and reopening the browser.
- [ ] No reader state is written to the database.

## Phase 5–7

### M31 — Attachments and on-demand cleanup script

**Scope**
- Temp upload to Supabase Storage under an id-based key, checksum/metadata verification, attach through a change set (editor only); attached files readable by anyone, temp uploads readable only by the editor (§11.1).
- `npm run cleanup`: a local script, not a cron job or public route. Only the project author runs it, from their own machine with the service-role key in a local `.env`; it is not deployed. It removes:
  - temp uploads older than a retention period (default 24 hours) that were never attached;
  - candidate snapshots, component results, and change sets that never published and are older than the retention period, but never anything referenced by a published snapshot or a saved view.
- Dry run by default, printing what it would delete; `--apply` actually deletes; `--older-than` overrides the retention period. Logs a summary of counts and bytes.
- Selection logic lives in pure functions so it can be unit tested; the script only wires them to Supabase.

**Unit tests**
- Key generation ignores user filenames; an unverified upload cannot be attached.
- Cleanup selection never picks an attached upload, a published or pinned snapshot, or a component result still referenced by one.
- Cleanup selection picks only items older than the retention period.
- Dry run performs no deletes; `--apply` deletes exactly the selected set.
- The script refuses to run without a service-role key and when `NODE_ENV=production` is set in a deployed environment.

**Acceptance criteria**
- [ ] Anonymous visitors can open attached files but not temp uploads, and cannot upload.
- [ ] Running the script on the local stack removes a seeded abandoned upload and draft, and leaves published history untouched.
- [ ] Turning cleanup into a scheduled job is listed as later work, not built.

### M32 — Scale, density, and hardening

Split into four PRs when reached; each keeps the unit-only rule.

- **M32a Optimized solver:** faster calendar-bound path; unit tests assert equivalence with the reference solver on randomized and fixture graphs (§8.3).
- **M32b Dense views:** aggregation buckets labeled "events that could fall in this period", lane virtualization, scroll/selection preservation by event id (§10.6). Unit tests on bucketing (non-additive totals) and anchor preservation.
- **M32c One possible arrangement (optional):** witness-based layout mode labeled illustrative; unit tests that every arrangement passes the rule checker; omit if not ready (§8.5).
- **M32d Production readiness:** staging vs production Supabase/Vercel split, resource limits, monitoring/metrics from §11.4, extending the on-demand cleanup script to cover everything §11.4 retention needs (still run by hand), backup/restore runbook. Unit tests on limit enforcement and retention rules.

**Acceptance criteria**
- [ ] Measured targets agreed on representative fixtures (§11.4); failed solver results never appear as valid history.

---

## M33 — Browser user-flow test catalogue

**Goal:** the list of flows that must work in a real browser once the app is complete. Use it for a manual test pass, and later as the spec for a Playwright suite. This milestone **does not** add Playwright or any browser-testing dependency.

**Deliverable:** this catalogue kept up to date, plus a manual test run record (date, build, pass/fail per flow).

### Browsing, sign-in, and reader state
1. Visit without signing in; every timeline, event, and saved view is readable and no sign-in prompt appears.
2. An anonymous visitor sees no edit controls, and a direct write request fails with a clear message.
3. The editor signs in, sees edit controls, reloads (still signed in), and signs out.
4. There is no sign-up page, and a signed-in account that is not the editor cannot edit.
5. Leave a timeline part-way through, close the tab, and come back; the app offers to continue at the same timeline, position, and selected event.
6. Bookmark several events, restart the browser, and they are still listed; remove one and clear all.
7. Bookmark an event the editor later archives; the bookmark shows it is no longer available instead of breaking.
8. Clearing the browser's cookies resets the checkpoint and bookmarks without errors.

### Events and timing
9. Create a momentary event with an exact date; it shows as a point marker with the date at stated precision.
10. Create an event with a year-only date; it shows as a whole-year bucket labeled "In [year]", not 1 January.
11. Create an event with a month-only and a day-only date; each shows the correct bucket.
12. Enter a BCE date; labels show BCE correctly and the event sorts before CE events.
13. Enter a Julian-calendar date; it converts and aligns with the equivalent Gregorian event.
14. Enter "around 1250" with no tolerance; it shows an approximate badge, not a hard band.
15. Enter an unsupported calendar or text date; it saves, shows "normalization pending", and keeps the original text.
16. Create an undated event; it appears in the unplaced order panel labeled "Date unknown".
17. Add "X before Y" between two undated events; the order panel shows the arrow.
18. Add a rule anchoring one event of an undated branch; only logically implied bounds appear on the others.
19. Create a duration event with uncertain start and end; possible extent and definite core both render, with a legend.
20. Create a duration with an empty definite core; only the possible extent shows.
21. Add a minimum/maximum gap and a duration bound; bounds narrow accordingly.
22. Add a containment rule; the inner event's bounds fall within the outer event.
23. Try to enter a gap in months or years; the UI explains it is not supported yet.
24. Replace an event's exact date; the old date disappears everywhere and only the new one is active.
25. Delete a rule that bridged two groups; both groups recompute independently.

### Validation and conflicts
26. Add a contradictory rule (exact same instant plus "A before B"); the save is rejected, the conflict chain is shown, and the published timeline is unchanged.
27. Create a floating cycle (A before B before A) with no dates; it is rejected with the cycle explained.
28. Gap contradiction (A at day 0, B at day 10, gap at least 20 days) is rejected.
29. Two unknown instants in the same day with "A before B" are accepted.
30. An edit that exceeds the size limit is rejected with a clear limit message; the previous timeline stays as it was.
31. In two tabs signed in as the editor, make individually valid but jointly contradictory edits at the same time; only one publishes and the other tab is told to revise.

### Timelines and comparison
32. Create two timelines and add the same existing event to both; it is one event, not a duplicate.
33. Editing the shared event's timing updates it in both timelines.
34. Editing a timeline-specific title override changes only that timeline's label.
35. Removing the event from one timeline leaves it in the other and keeps its rules.
36. Save a view with both timelines in lanes mode; every lane uses the same calendar scale.
37. Switch to merged mode; the shared event appears once with both timeline badges.
38. Add or remove a timeline from the view; existing events' bounds do not change.
39. Reproduce the §2 worked example; X and Y show their full bands and their order shows "unknown".
40. Add "X before Y"; the order shows "before" while the bands still overlap and do not move.
41. Select an event; the panel shows its band, the rules that bound it, and the explanation chain.
42. An event constrained by an event outside the selected timelines still shows the correct bounds and explanation.
43. Pan and zoom; bands clipped at the viewport edge show a continuation indicator, not a new date.
44. Open and inclusive endpoints are distinguishable without color.
45. Reload a saved view; the selection, mode, and lane order are restored.

### Accessibility and layout
46. Navigate events and the selection panel with the keyboard only.
47. The table projection lists the same events and bounds as the chart.
48. Use the app at phone width and with large text; labels do not overlap critical controls.
49. Light and dark appearance both keep every timing state distinguishable.

### Attachments
50. The editor uploads an image to an event; it displays and downloads for anonymous visitors too.
51. An upload that was never attached cannot be opened by an anonymous visitor.

### Scale (after M32)
52. A dense view shows aggregate buckets labeled "events that could fall in this period".
53. Selection and scroll position survive a timing edit.
54. "One possible arrangement" mode, if shipped, is clearly labeled illustrative.

**Acceptance criteria**
- [ ] Every flow has expected results written next to it before testing starts.
- [ ] A complete manual pass is recorded against a production-like deployment.
- [ ] Any Playwright suite added later maps one-to-one to these flow numbers.

---

## After M33 (deferred)

### P1 — Exports (JSON/CSV), outbox, and job worker

Deferred until the app is built and M33 has passed. Exports are the first feature that needs work outside a request, so the outbox and a job worker come with them.

**Scope**
- `outbox` table written in the same transaction as `publish_snapshot` (§7.3 steps 8 and 10); `exports` table and private `exports` bucket.
- `POST /exports` creating an operation; a worker writes snapshot-pinned JSON and CSV with an expiry; columns per §11.2; illustrative fields separately named.
- How the worker is triggered (scheduled or on demand) is decided in this milestone; expired exports join the cleanup script until then.

**Unit tests:** CSV has explicit bound/inclusivity columns and empty cells for unknowns, never guessed scalars; JSON round-trips through M9 schemas; an export pins the requested snapshot even if a newer one is published; processing the same outbox row twice is a no-op.

**Acceptance criteria**
- [ ] An export and the view it came from describe the same history.

**Browser flows to add to the catalogue**
- Export a view as JSON and CSV; files include bounds, inclusivity flags, snapshot ids, and empty cells for unknown dates.
- Edit an event while an export runs; the export reflects the snapshot that was requested.

### P2 — Reader accounts and multi-user spaces

Deferred until after M33. The MVP has one editor and anonymous readers.

**Scope**
- Public sign-up and sign-in for readers.
- History spaces that users create, `space_members` with `owner | editor | viewer` roles, invitations by email, and private spaces.
- RLS rewritten from `is_editor()` to per-space membership; attachments and results follow the same rules (§11.3).
- On a reader's first sign-in, copy their cookie checkpoint and bookmarks into their account.

**Browser flows to add to the catalogue**
- Sign up, sign in, sign out; the session persists across reloads.
- Create a space; it appears only for its members.
- Invite a second user as editor and as viewer; each sees the right controls.
- A viewer cannot edit, and a direct edit attempt fails with a clear message.
- A non-member cannot open a private space by URL, or its attachments.
- Cookie bookmarks appear in the account after first sign-in.
