# AGENTS.md

Guidelines for coding agents (and humans) working in this repository. Read this file first, every session.

## 1. What this repo is

Time Weave is a reading app for historical lives with honest, uncertain dates. One author edits a private workspace; anonymous readers only ever see immutable, fully checked releases.

Stack: **Next.js (App Router) + TypeScript** on **Vercel**, **Supabase** (Postgres, Auth, Storage), **Tiptap** for rich text, **Vitest + fast-check** for tests, strict **ESLint + Prettier**.

## 2. How to read the docs

The scope is broken into milestones. Read in this order, and stop as soon as you have what the task needs.

1. **[`docs/milestones/README.md`](docs/milestones/README.md)**: the architecture, module table, decisions, and the milestone list with dependencies. Always read this first.
2. **The milestone file you are working on** (`docs/milestones/mNN-*.md`): scope, unit tests, and acceptance criteria. This is your contract for the PR. Do not build things it doesn't list.
3. **The plan sections it cites.** Milestone files refer to [`time-weave-plan.md`](time-weave-plan.md) by `§` number (for example `§5.8`). The plan is long (about 1,700 lines): jump to the cited headings (`grep -n '^### 5.8' time-weave-plan.md`) instead of reading it end to end. Always check **§1.5 Invariants**, which apply to every milestone.
4. **Designs**, for UI milestones only: [`docs/design/README.md`](docs/design/README.md) maps board codes (`W3`, `M5`, …) to files in `docs/design/canvas/`. W = web, M = mobile. Sample names and dates in boards are illustrative only.
5. **ADRs** in `docs/adr/` (written in M1) once they exist. An ADR overrides the plan where they differ.

Source-of-truth order when documents disagree: **the person's latest instruction > ADRs > milestone file > milestones README > `time-weave-plan.md` > designs**. If you find a real conflict, don't pick silently: note it in the PR description and ask.

Ignore `docs/archive/`. `timeline-platform-plan.md` is superseded; never plan or build from it.

### Working on a milestone

- One milestone = one PR (some milestones say they are split into a few small PRs, e.g. M26a/b/c). Keep `main` deployable and CI green.
- Check the milestone's **Depends on** column. Don't start a milestone whose dependencies aren't merged; don't pull later milestones' work forward.
- Every acceptance-criteria checkbox must be met or explicitly called out as not met in the PR.
- If you have to make a decision the docs don't cover, make the smallest reasonable one, say so in the PR, and don't widen scope.

## 3. Module architecture and import rules

Code is split into modules with **one-way dependencies**. ESLint enforces them (M2); these rules are the intent behind the lint config.

### Layers (lower layers never import higher ones)

| Rank | Module | Path | May import (inside the app) |
|---|---|---|---|
| 0 | Helpers | `src/lib/helpers` | **nothing** |
| 0 | Calendar | `src/lib/calendar` | **nothing** (not even helpers) |
| 1 | Domain | `src/lib/domain` | calendar, helpers |
| 2 | Profile | `src/lib/profile` | domain, calendar, helpers |
| 2 | Timing engine | `src/lib/timing` | calendar, domain (types only), helpers. **Never** profile. |
| 2 | Rich text | `src/lib/richtext` | domain, helpers |
| 2 | Reader state | `src/lib/reader` | domain, helpers |
| 3 | Server | `src/lib/server` | any `src/lib/*` above |
| 3 | Components | `src/components` | pure `src/lib/*` (ranks 0–2). **Never** `src/lib/server`. |
| 4 | App | `src/app/(public)`, `src/app/author` | anything above, but client components never import `src/lib/server` |
| — | Database | `supabase/` | SQL only; no TS imports |
| — | Scripts | `scripts/` | `src/lib/*`; never imported by app code |

Rules:

- **No cycles, anywhere.** Not between modules, not between files inside one module. `import/no-cycle` is on; don't disable it. If two files need each other, move the shared part down into a third file that both import.
- **Import a module only through its public entry point** (`src/lib/calendar/index.ts`, etc.). No deep imports like `@/lib/calendar/internal/julian` from outside the module. Inside a module, use relative imports.
- **Siblings at the same rank don't import each other** unless the table above allows it (for example, richtext must not import timing).
- **Pure modules (ranks 0–2) do no I/O**: no `fetch`, no Supabase, no `next/*`, no `process.env`, no `window`/`document`. They must run unchanged in the browser and on the server.
- **Supabase client only in `src/lib/server`** (and `scripts/`). Server-only files start with `import 'server-only'`.
- `src/app/author/**` must not be reachable without the author role; `src/app/(public)/**` must never trigger solving or read workspace data.

### Helpers are leaf files

`src/lib/helpers/` holds small, generic, pure functions (string, array, assertion, result-type utilities).

- A helper file imports **nothing from the app**: no `@/…` imports, no relative imports outside its own file. Only TypeScript built-ins (and, rarely, a tiny pure npm package that is already a dependency).
- One concern per file (`assert-never.ts`, `group-by.ts`), named exports only, no side effects at import time, no module-level state.
- A helper is generic. If it knows about entities, events, dates, roles, or releases, it isn't a helper: it belongs in the module that owns that concept.
- Date or calendar logic is **never** a helper. It goes in `src/lib/calendar`.
- Each module may also keep its own private leaf files (e.g. `src/lib/timing/internal/`), following the same rule: they import only from below them, never from the module's `index.ts`.

## 4. Stack best practices

### TypeScript

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` stay on. No `any`; use `unknown` and narrow. No non-null `!` assertions to silence the compiler.
- `import type` for type-only imports.
- Exhaustive `switch` on unions with an `assertNever` default.
- Prefer plain functions and data over classes. Keep functions small and side-effect free where possible.
- Validate every boundary (API input, DB rows, cookies, imports, Tiptap JSON) with the Zod schemas in `src/lib/domain`; trust types only after parsing.

### Next.js (App Router)

- Server Components by default. Add `'use client'` only on the smallest leaf component that needs state, effects, or browser APIs.
- Data fetching happens on the server (Server Components or route handlers) via `src/lib/server`, never directly from client components.
- Public read routes are release-pinned (`/r/{release}/…`) and cacheable by release; don't make them depend on cookies or auth.
- Only `NEXT_PUBLIC_*` env vars reach the browser. The service-role key never does.
- Default exports only where Next.js requires them (`page.tsx`, `layout.tsx`, `route.ts`, etc.); named exports everywhere else.
- Follow the accessibility rules in plan §10.9: every action has a visible button, nothing depends on gestures alone, Arabic names are bidi-isolated.

### Supabase

- Schema changes only through migration files in `supabase/migrations/`, never by editing the hosted database. Run them on the local stack first.
- The database denies anonymous access to every table. The author is the only signed-in user; sign-ups are off.
- After any migration, regenerate types with `npm run db:types` and commit them. Don't hand-edit generated types.
- Store times as `numeric` seconds from the declared epoch and ranges as `numrange` with explicit inclusivity (ADR 0003, plan §6.6). Never store a guessed or display date.

### Dates, calendars, and exact arithmetic

- **All date and calendar rules live in `src/lib/calendar`.** `Date`, `Intl.DateTimeFormat`, Temporal, and date libraries are banned elsewhere (the only exception is audit timestamps in `src/lib/server`).
- The timing engine uses exact `BigInt` / rational arithmetic. `parseFloat`, `Number(...)`, and `Math.*` are banned in `src/lib/timing`.
- Missing dates stay missing and unknown order stays unknown (§1.5). Never turn "circa" or partial input into hard bounds, never show a midpoint as a date.

### Rich text (Tiptap)

- Stored as schema-versioned ProseMirror JSON; one schema per field with only the tools §7.9 allows.
- Render only through the shared renderer in `src/lib/richtext` (same HTML on browser and server). Never render raw HTML or use `dangerouslySetInnerHTML` on authored content.
- Names, honorifics, and links are nodes (`entityMention`, `honorific`, `eventRef`), never plain text inside the story.

### No background jobs

No cron, queues, or workers. Publishing runs inside the request. Maintenance is `npm run cleanup`, run by hand by the author.

## 5. Testing

- Every PR ships **unit tests only**, with Vitest (and fast-check for property tests). Test files sit next to the code as `*.test.ts`.
- **No Playwright or any browser-test dependency** until the browser-flows milestone (M49). No pgTAP or database test suite: migrations and access rules are checked by hand on the local Supabase stack against the milestone's acceptance criteria. Say in the PR what you checked.
- Use the acceptance fixtures from M13 (`src/lib/domain`) instead of inventing new sample histories.
- Pure modules should be tested without mocks. Mock the Supabase client only in `src/lib/server` tests.
- When a test fails, re-run just the failing tests while fixing; run the whole suite once before pushing.

## 6. Code quality gates

Before every commit and push, all of these must pass with **zero warnings**:

```sh
npm run format:check
npm run lint        # --max-warnings=0
npm run typecheck
npm run test
```

- Don't add `eslint-disable`, `@ts-ignore`, or `@ts-expect-error` to get green. If a rule is genuinely wrong for a line, use the narrowest disable with a comment explaining why, and mention it in the PR.
- Don't weaken lint, TypeScript, or Prettier config in a feature PR.
- No dead code, commented-out code, or `console.log` (use `console.warn`/`console.error` only when intended).

## 7. Git and PRs

- Branch from up-to-date `main`. Small, focused commits with imperative messages ("Add Julian day-number conversion").
- PR title names the milestone: `M9: Calendar core, Gregorian and Julian`.
- PR description: what the milestone asked for, what was done, the acceptance-criteria checklist (ticked or explained), any decision you made that the docs didn't cover, and any doc conflicts you found.
- Never commit secrets, `.env*` files, or the service-role key.
- New dependencies need a one-line justification in the PR. Prefer none.

## 8. Quick don'ts

- Don't build from `docs/archive/`.
- Don't import upward or sideways across the layer table; don't create cycles.
- Don't put domain knowledge in helpers or date logic outside `src/lib/calendar`.
- Don't import `src/lib/server` or the Supabase client from client code.
- Don't use floating point in the timing engine.
- Don't add cron jobs, exports, reader accounts, or Playwright before their milestones (P1, P2, M49).
