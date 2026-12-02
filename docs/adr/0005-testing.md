# ADR 0005: Testing policy

**Status:** Proposed (M1). Becomes Accepted when the author approves the PR.

## Context

Plan §14.2 lists unit tests, property tests, PostgreSQL integration tests, browser tests, and end-to-end tests. The milestones README and [`AGENTS.md`](../../AGENTS.md) (rule 6) cut that down for the build: unit tests only, with no Playwright, browser tests, or database test suite until M49. M2 sets up the tooling, and every later milestone lists its unit tests. This ADR is the single statement of the policy so that nobody has to infer it from the plan.

## Decision

### What we run

- **Vitest** is the test runner, and **fast-check** is used for property tests.
- Test files are named `*.test.ts` and sit **next to the code** they test (`src/shared/timing/closure.ts` and `src/shared/timing/closure.test.ts`).
- **No mocks in `src/shared`.** It is pure code, so tests call it directly. The Supabase client is mocked only in `src/server` tests, to check that repositories build the expected queries.
- Tests use the acceptance fixtures in `src/shared/fixtures` (M13), not invented histories. Only `*.test.ts` files may import fixtures.
- Tests are deterministic: no network, no real clock, and no unseeded randomness. fast-check prints the seed of a failing run, and a bug it finds is kept as a plain regression test.
- Property tests are used where the plan asks for them (§14.2): calendar conversions, envelopes, the codecs of ADR 0003, input-order independence, monotonic narrowing, redundant-rule invariance, and equivalence between the reference and production solvers.
- Client components and the shared renderer may be unit-tested in Vitest's `jsdom` environment (for example keyboard navigation, or identical HTML from the renderer in both environments). That is a unit test, not a browser test. `jsdom` and any testing-library package are added by the first milestone that needs them, with a one-line reason in its PR.
- Coverage is reported by Vitest. There is no coverage threshold in MVP 1, because the gates are the plan's fixtures and the §14.1 rows, not a percentage.

### What we do not run before M49

| Not used | Instead |
|---|---|
| Playwright, Cypress, or any real-browser test | The 67 flows in [M49](../milestones/m49-browser-flows.md), run by hand or later automated. |
| pgTAP, a database test suite, or integration tests against PostgreSQL | Hand checks on the local Supabase stack (below). The plan's "PostgreSQL integration tests" (§14.2, Phase 2) are replaced by these. |
| A Supabase container or any database in CI | Nothing in CI needs a database. |
| End-to-end tests | M49. |

A later ADR can change this after M49. Nothing here forbids it.

### Migrations and access rules: checked by hand

Each database milestone (M3, M5, M6, M22) is checked on the local stack (`supabase start`, then `supabase db reset` from a clean state) against its own acceptance criteria. The PR body lists, for every criterion, the SQL or request that was run and what it returned, and it says so plainly if a check could not be run. The anonymous, non-author, `aal1` (password-only author, allowed since [ADR 0006](0006-password-only-authoring.md)), and `aal2` checks in [ADR 0004](0004-access-model.md#hand-checks) apply to every migration that adds tables. M5 and M6 also check the constraints that [ADR 0002](0002-database-schema.md) lists: append-only version rows, the deferred lifespan constraint, `numrange(100,100,'[]')` overlap, empty and malformed windows, the single `site_state` row, and the query that finds events with no component result. After each migration the author of the PR runs `npm run db:types` and commits the result.

The one place where SQL is read in a unit test is the check that the starter roles in `src/shared/conventions` match the seed rows in the migrations (ADR 0002). It parses the migration files as text and needs no database.

### Lint, format, and types

- ESLint with strict type-checked rules and Prettier, both with **zero warnings** (`--max-warnings=0`). Never get to green by weakening config or suppressing rules. If a rule is wrong for one line, use the narrowest disable, explain why in a comment, and point it out in the PR.
- TypeScript with `strict`, `noUncheckedIndexedAccess`, and `exactOptionalPropertyTypes`.
- The import and arithmetic rules that [`AGENTS.md`](../../AGENTS.md) lists are lint rules (M2), each with a fixture test that proves a violation fails.

### CI and hooks

- GitHub Actions runs on every pull request and on pushes to `main`: install with `npm ci`, then `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm run test`. Any warning or failure fails the job, and the job is a required check for merging.
- M1 was documentation only. From M2 on, the repo has a `package.json` and these checks.
- Locally, a pre-commit hook (Husky and lint-staged, M2) formats and lints staged files. The full set is `npm run format:check && npm run lint && npm run typecheck && npm run test`, and it is run before every push.
- While fixing a failure, re-run only the failing tests, and run the full set once before pushing.

### What a PR shows

- Every unit test its milestone file lists, and the milestone's acceptance criteria, each marked met or explained.
- For database milestones, the hand-check log described above.
- Any decision the docs did not make, any conflict found between documents, and each new dependency with a one-line reason ([`AGENTS.md`](../../AGENTS.md) §5).

## Consequences

- Fast feedback: CI needs no database, browser, or secrets, and a full run stays quick enough to run before every push.
- Database behaviour and the rendered pages are checked by people, not machines, until M49. A schema or policy regression in M5 to M6 is caught only if the next person re-runs the hand checks. The mitigations are the acceptance criteria written into each migration milestone, the restore check in M48, and the flows in M49.
- Logic that would normally sit in SQL stays thin, because SQL is not unit-tested. The plan already keeps solving, normalization, and validation in TypeScript, and the schema relies on constraints only for simple invariants.
