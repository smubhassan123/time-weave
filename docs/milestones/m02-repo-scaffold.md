# M2 — Repository scaffold, ESLint + Prettier rules, and CI

[← M1](m01-architecture-decisions.md) · [All milestones](README.md) · [M3 →](m03-supabase-setup.md)

| Module | Plan phase | Depends on |
|---|---|---|
| tooling | — | M1 |

**Summary:** Next.js and TypeScript app with strict ESLint and Prettier rules, a pre-commit hook, Vitest, and CI.

**Goal:** an empty but working Next.js app with strict tooling.

**Scope**
- Next.js App Router + TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), path aliases.
- **Prettier:** committed `.prettierrc` and `.prettierignore` (build output, generated DB types, lockfile).
- **ESLint** (flat config) with `eslint-config-prettier`:
  - `typescript-eslint` `strict-type-checked` and `stylistic-type-checked`;
  - `next/core-web-vitals`, `react-hooks`, `jsx-a11y` (§10.9);
  - import ordering, no cycles, no unused code, no default exports outside Next.js route files;
  - `eqeqeq`, `curly`, `no-console` (warn/error allowed), `no-floating-promises`, `switch-exhaustiveness-check`, `consistent-type-imports`;
  - import boundaries: `src/lib/calendar` imports nothing else in the app; `src/lib/timing` imports only `src/lib/calendar` types and nothing from Next.js, Supabase, or `src/app`; `src/lib/richtext` imports only `src/lib/model`; `src/lib/model` never imports `src/lib/conventions`; `src/lib/fixtures` is imported only by test files; client components cannot import `src/lib/server`;
  - exact arithmetic in `src/lib/timing`: `parseFloat`, `Number(...)`, and `Math.*` banned;
  - dates in one place: `Date`, `Intl.DateTimeFormat`, and date libraries banned outside `src/lib/calendar`, except audit timestamps in `src/lib/server`;
  - `--max-warnings=0`.
- Scripts: `format`, `format:check`, `lint`, `lint:fix`, `typecheck`, `test`.
- Husky + lint-staged pre-commit hook; `.editorconfig`; VS Code recommended extensions.
- Layout: the modules in the [architecture](README.md#architecture): `src/lib/calendar`, `src/lib/model`, `src/lib/conventions`, `src/lib/fixtures`, `src/lib/timing`, `src/lib/richtext`, `src/lib/reader`, `src/lib/server`, `src/app/(public)`, `src/app/author`, `src/components`, `scripts/`, `supabase/`.
- Vitest + fast-check with coverage; GitHub Actions running format check, lint, typecheck, and tests.

**Unit tests**
- Smoke test for Vitest and fast-check.
- Lint fixture tests: an engine file importing `next` or using `parseFloat`, and a UI file calling `new Date()`, each fail lint.

**Acceptance criteria**
- [ ] All four checks pass locally and in CI with zero warnings.
- [ ] The pre-commit hook fixes or blocks a misformatted or rule-breaking commit.
- [ ] `npm run dev` serves a placeholder page.
