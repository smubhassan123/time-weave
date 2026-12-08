# AGENTS.md

Rules for coding agents working in this repo. Read it at the start of every session.

Siyar is a reading app for historical lives with uncertain dates. One author edits a private workspace; anonymous readers only see immutable, fully checked releases. Stack: Next.js (App Router) + TypeScript on Vercel, Supabase (Postgres, Auth, Storage), Tiptap, Vitest + fast-check, strict ESLint + Prettier.

## Hard rules

1. Work on one milestone at a time, and stay inside its scope ([§1](#1-find-your-task-in-the-docs)).
2. Lower layers never import higher ones, and imports never form a cycle ([§2](#2-modules-and-imports)).
3. Every date and calendar rule lives in `src/shared/calendar`. The timing engine never uses floating point.
4. The Supabase client and secrets stay in `src/server` and `scripts/`. They never reach client code.
5. Missing dates stay missing and unknown order stays unknown. Never invent bounds or show a midpoint as a date (plan §1.5).
6. Write unit tests only: no Playwright, browser tests, or database test suite until M49.
7. Format, lint, typecheck, and test must all pass with zero warnings. Never get to green by weakening config or suppressing rules.
8. Nothing that runs in the background: no cron, queues, or workers.
9. Keep code simple and reuse it: one shared implementation per concern (API calls, errors, data access, validation), never a second pattern beside it ([§3](#3-stack-practices)).

## 1. Find your task in the docs

Read in this order, and stop once you have what you need:

1. [`docs/milestones/README.md`](docs/milestones/README.md): architecture, decisions, and the milestone list with dependencies.
2. **Your milestone file** (`docs/milestones/mNN-*.md`). Its scope, unit tests, and acceptance criteria are the contract for your PR.
3. **The plan sections it cites.** `§5.8` means section 5.8 of [`time-weave-plan.md`](time-weave-plan.md). The plan runs to about 1,700 lines, so jump to the heading (`grep -n '^### 5.8' time-weave-plan.md`) rather than reading it all. §1.5 (Invariants) applies to every milestone.
4. **Designs** (UI milestones only). [`docs/design/README.md`](docs/design/README.md) maps board codes to files in `docs/design/canvas/`: `W` boards are web and `M` boards are mobile. Names and dates in the boards are sample data.
5. **ADRs** in [`docs/adr/`](docs/adr/README.md).

When documents disagree, the one listed earlier wins: the person's latest instruction, then ADRs, then your milestone file, then the milestones README, then the plan, then the designs. Point out every conflict you find in the PR, even when this order settles it. Never read or build from `docs/archive/`.

**Scope discipline**
- Each milestone is one PR, except where the milestone file splits it (for example M26a, b, c). Keep `main` deployable.
- Don't start a milestone until everything in its **Depends on** column is merged. Don't pull in work that belongs to a later milestone, and leave out anything the milestone doesn't list.
- Where the docs are silent, choose the smallest reasonable option and record it in the PR.
- When a PR changes a decision, update the docs that state it (milestone file, README, ADR) in the same PR.

The commands named in §4 are the checks every PR must pass.

## 2. Modules and imports

`src/` has four top-level folders, and imports between them only go one way:

```
src/app     → Next.js routes and pages (thin: compose server data and client components)
src/client  → browser-only code
src/server  → server-only code
src/shared  → pure code that runs in both; imported by server and client
```

`app` may import `client`, `server`, and `shared`. `client` and `server` may import `shared` but never each other. `shared` imports none of the other three.

The lint rules from M2 enforce the table below, in `eslint-rules/module-boundaries.mjs`. If you change it, update `docs/milestones/README.md` and that file in the same PR.

| Rank | Module | Path | May import from the app |
|---|---|---|---|
| 0 | Helpers | `src/shared/helpers` | nothing |
| 0 | Calendar | `src/shared/calendar` | nothing |
| 0 | Types | `src/shared/types` | nothing (types only, no runtime code) |
| 0 | Strings | `src/shared/strings` | nothing |
| 1 | Model | `src/shared/model` | calendar, types, helpers |
| 2 | Conventions | `src/shared/conventions` | model, calendar, helpers |
| 2 | Timing engine | `src/shared/timing` | calendar, model (types only), helpers |
| 2 | Editor | `src/shared/editor` | model, helpers, strings |
| 3 | Authoring | `src/shared/authoring` | model, conventions, calendar, helpers, strings |
| 3 | Fixtures | `src/shared/fixtures` | model, conventions, calendar, helpers. Only `*.test.ts` files may import it. |
| 3 | Server | `src/server` (incl. `src/server/helpers`) | `src/shared` |
| 3 | Client | `src/client/components`, `src/client/reader`, `src/client/api`, `src/client/author`, `src/client/helpers` | `src/shared` |
| 4 | App | `src/app/(public)`, `src/app/author`, `src/instrumentation.ts`, `src/proxy.ts` | everything above, but a `'use client'` file never imports `src/server` |
| — | Scripts | `scripts/` | `src/shared`, `src/server`. App code never imports scripts. |
| — | Database | `supabase/` | SQL only |

A module imports only what its row lists. Modules at the same rank can't import each other unless the table allows it.

- **Test support lives in `testing/` folders** (for example `src/server/repo/testing/`). Only `*.test.ts` files and other files in a `testing/` folder may import from one, and coverage ignores them.
- **No cycles at any level,** between modules or between files inside one module. If two files need each other, move the shared part into a third, lower file.
- **Use the public entry point.** From another module, import `@/shared/<module>` (its `index.ts`), never a file inside it. Within a module, use relative imports, and internal files never import their own module's `index.ts`.
- **`src/shared` is pure.** It has no I/O and doesn't touch `next/*`, Supabase, `fetch`, `process.env`, `window`, or `document`. The same code runs in the browser and on the server.
- Every file in `src/server` begins with `import 'server-only'`. Every client component lives in `src/client` and begins with `'use client'`.
- Public pages (`src/app/(public)`) never trigger solving or read workspace data. Every page under `src/app/author` requires the author role.
  - **The one exception is the author's preview (M70, ADR 0004 rule 4):** `/author/preview/…` is the public pages read as release `PREVIEW_RELEASE`, with the workspace planned in memory (`src/server/preview`) for the signed-in author only. Nothing else in `src/app/(public)` plans, solves, or reads workspace data.

### What each module is for

The names are easy to mix up, so check here before deciding where code goes:

- **Model** (`src/shared/model`): the generic shapes of the app (entities, events, participations, timing rules, sources, reading paths, API responses) as Zod schemas and the types inferred from them. It knows nothing specific to Islamic history.
- **Types** (`src/shared/types`): the generated database types (`database.ts`, from `npm run db:types`) and any other plain types that both server and client need. No runtime code.
- **Strings** (`src/shared/strings`): every user-facing string of the UI, in English at launch, as one plain nested object (`en.ts`) exported through `index.ts`. Components read their text from here instead of writing literals, so a later milestone can add other languages beside it. No logic and no imports.
- **Conventions** (`src/shared/conventions`): Islamic history configuration and reference data, written as code from plan §11. This covers the name schema and its validator, the starter roles and each one's timing property, honorific keys and display forms, entity-type start and end names, default display calendars, the page looks, and the imagery policy. It is mostly lookup tables plus a few validators. It doesn't transform data, and it doesn't hold the author's records. The author's choices (which honorific a person gets, the eras themselves) are stored in the database. Custom roles added by the author are stored in the `roles` table, which is seeded from the starter roles defined here ([ADR 0002](docs/adr/0002-database-schema.md#custom-roles-and-the-conventions-version)). Every release records a `conventions_version`, so bump it whenever this module's behaviour changes. In the plan, "domain" means a field of history, which is why the plan calls this "domain conventions".
- **Editor** (`src/shared/editor`): everything about rich text that both sides need. That means the Tiptap/ProseMirror schema and extensions for each field, validation, derived search text, the name and text matching and ranking that search and the pickers share, and the one renderer used for both previews and public pages. The React editor UI that uses it lives in `src/client/components`.
- **Authoring** (`src/shared/authoring`): pure mappings from what the author types to what is stored, used by both the editor forms and the import: a typed date to a date rule's fields, a name to a slug, and the operation that creates an entity with its lifespan event. It decides nothing about Islamic history (that is conventions) and has no UI.
- **Fixtures** (`src/shared/fixtures`): the plan's worked examples (§3) and §14.1 correctness rows stored as data, each with its expected result. They're for tests only.
- **Helpers**: small generic utilities with no history knowledge at all. There are three places for them (see below).
- **Server** (`src/server`): repositories, workspace edits, the release builder and publishing, and read services. Mappers, meaning code that converts data from one shape to another (database rows to model objects, `numrange` text to bounds), live here too.
- **Client** (`src/client`): client components (Tiptap editor UI, weave canvas, display settings), reader state (the progress cookie), the one browser API utility and hook (`src/client/api`: `apiFetch`, `useApiAction`), and the author workspace's client code (`src/client/author`: shell, forms, and their pure mappings).

### Helpers are leaf files

Put a helper in the narrowest folder that fits:

| Folder | For | Example |
|---|---|---|
| `src/server/helpers` | helpers only server code uses, which may rely on Node or Next.js server APIs | cache headers, rate-limit keys |
| `src/client/helpers` | helpers only client code uses, which may rely on browser APIs | focus management, viewport size |
| `src/shared/helpers` | generic, pure helpers that both server and client use | `assert-never.ts`, `group-by.ts` |

If only server or only client code uses a helper, keep it on that side. It moves to `src/shared/helpers` once both sides (or a `src/shared` module) need it, and only if it is pure.

- A helper file doesn't import anything from the app, and that includes other helpers. It may use TypeScript built-ins, its own side's runtime APIs, and, rarely, a small npm dependency that's already installed.
- One generic function or tightly related group per file. Named exports only, with no side effects and no module-level state.
- If a function knows about entities, events, roles, releases, or dates, it isn't a helper. It belongs in the module that owns that concept. Date logic always goes in `src/shared/calendar`.
- A module's private leaf files follow the same rule, for example `src/shared/timing/internal/`.

## 3. Stack practices

**Code design**

Write code the way a senior engineer would for a production app that one person maintains: plain, predictable, and the same everywhere. The aim is no throwaway code and no code that drifts apart between milestones.

- **Reuse before you write.** Search for an existing helper first (`src/*/helpers`, `src/server/repo`, the module you're in). If something close exists, use or extend it rather than writing a near copy. Extract shared code when you write the same logic a second time, not before.
- **One way to do each thing.** Each cross-cutting concern (data access, error handling, API calls, validation, formatting, cache headers, config) has one implementation that every caller goes through. If it doesn't exist yet, the first milestone that needs it builds it as the shared version and later milestones reuse it. If it doesn't fit, raise it in the PR and change the shared one; never add a second pattern next to it.
- **API calls go through one utility.** Browser code never calls `fetch` itself: one utility owns the request lifecycle (send, parse the response with the model schema, map failures to a typed error) and returns success or error to the caller as data. Components decide what to show, not how the call works. On the server, one route wrapper handles input parsing, auth, error-to-status mapping and the error response shape, so each route holds only its own logic.
- **Errors flow one way.** Lower layers throw typed errors (`RepoError`, and one shared app error for domain refusals). One boundary catches them, and callers receive a result or a typed error. Don't catch and rethrow with a new message, don't swallow errors, and keep user-facing error text in one place, not scattered through components.
- **Define each shape once.** The Zod schemas in `src/shared/model` are used on both sides. No duplicate types or hand-written validators for the same shape.
- **Keep it simple.** Plain functions and plain data: no base classes, generic "base service" layers, DI containers or event buses. Pass dependencies in as arguments (the `Db` client, the clock) instead of hidden module-level state. Small functions, early returns, shallow nesting, one job per file. Build what the milestone needs, with no speculative options, flags or extension points. Don't wrap a library only to rename its calls. Use the plan's and designs' words for names.

**TypeScript**
- Keep `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes` on. Don't use `any` (use `unknown` and narrow it) or the non-null `!`.
- Use `import type` for types, and close every `switch` over a union with an `assertNever` default.
- Prefer plain functions and data to classes. Name files in kebab-case. Use the path aliases `@/shared/*`, `@/server/*`, and `@/client/*`.
- Parse every boundary (request input, database rows, cookies, imports, Tiptap JSON) with the Zod schemas in `src/shared/model` before you trust its type.

**Next.js (App Router)**
- Use Server Components by default. Pages in `src/app` stay server components; anything that needs state, effects, or browser APIs is a small client component in `src/client/components`.
- Fetch data on the server through `src/server`, never from client components.
- Public read routes are pinned to a release (`/r/{release}/…`) and cached per release, so they must not depend on cookies or auth. The author's preview is the exception: it is the release `PREVIEW_RELEASE`, answers only to the author, and is never cached (`cachePerRelease`, `publicRoute`).
- Only `NEXT_PUBLIC_*` variables reach the browser. List each new variable in `.env.example`.
- Use default exports only where Next.js requires them (`page`, `layout`, `route`, and so on).
- Every action has a visible button, and nothing works by gesture alone. Arabic names are bidi-isolated (plan §10.9).

**Supabase**
- Change the schema only through files in `supabase/migrations/`, applied to the local stack first. Never edit the hosted database by hand.
- `npm run dev` starts and migrates the local stack first (`predev`, `scripts/ensure-local-db.mjs`; skip with `SKIP_LOCAL_DB=1`), and every server start validates the environment and logs whether the database answers (`src/instrumentation.ts`). Hosted migrations are applied by `.github/workflows/db-migrate.yml` once its secrets exist ([ADR 0006](docs/adr/0006-password-only-authoring.md)).
- Anonymous users get no access to any table. Sign-ups are off, and the author is the only user who signs in, with a password (TOTP is optional, [ADR 0006](docs/adr/0006-password-only-authoring.md)).
- After every migration, run `npm run db:types` and commit the output (`src/shared/types/database.ts`). Never hand-edit generated types.
- Store times as `numeric` seconds from the epoch and ranges as `numrange` with explicit inclusivity (plan §6.6). Never store a guessed or display date.

**Dates and arithmetic**
- `Date`, `Intl.DateTimeFormat`, Temporal, and date libraries are banned outside `src/shared/calendar`. The one exception is audit timestamps in `src/server`.
- `src/shared/timing` uses exact `BigInt`/rational arithmetic. `parseFloat`, `Number(...)`, and `Math.*` are banned there.

**Rich text (Tiptap)**
- Store it as schema-versioned ProseMirror JSON, with one schema per field allowing only the tools listed in plan §7.9.
- Render it only through the shared renderer in `src/shared/editor`. Never put authored content through `dangerouslySetInnerHTML`.
- Names, honorifics, and links are nodes (`entityMention`, `honorific`, `eventRef`), never plain text.

## 4. Tests and checks

- Use Vitest (and fast-check for property tests). Name test files `*.test.ts` and keep them next to the code.
- For test data, use the acceptance fixtures in `src/shared/fixtures` (M13) instead of making up histories.
- Test `src/shared` modules without mocks. Mock the Supabase client only in `src/server` tests.
- Migrations and access rules are checked by hand against the milestone's acceptance criteria on the local Supabase stack. List what you checked in the PR.

Run all of these before every push:

```sh
npm run format:check && npm run lint && npm run typecheck && npm run test
```

While you fix a failure, re-run only the failing tests, then run the full set once before you push. Don't add `eslint-disable`, `@ts-ignore`, or `@ts-expect-error`, and don't loosen config. If a rule really is wrong for one line, use the narrowest disable, add a comment saying why, and point it out in the PR. Don't leave dead code, commented-out code, or `console.log` behind.

## 5. Git and PRs

- Branch from an up-to-date `main`. Write small commits with imperative messages.
- Open every PR as a **draft**. GitHub CI doesn't run on drafts, to save Actions minutes, so run the full checks in §4 plus `npm run build` locally before each push, including follow-up fixes. Once all follow-up fixes are pushed, mark the PR ready for review. That runs CI once on GitHub, and it must pass before you merge to `main`. A push after that runs CI again, so finish the fixes before marking it ready.
- Start the PR title with the milestone: `M9: Calendar core, Gregorian and Julian`.
- In the PR body, list each acceptance criterion as met or explain why it isn't. Also cover decisions you made that the docs don't, doc conflicts you found, and what you checked by hand.
- Each new dependency needs a one-line reason in the PR. Prefer adding none.
- Never commit secrets, `.env*` files (except `.env.example`), or the service-role key.
