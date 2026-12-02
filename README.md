# Time Weave

A reading app for historical lives with honest, uncertain dates, starting with Islamic history.

- [`AGENTS.md`](AGENTS.md): working rules for coding agents and contributors: how to read the docs, module layout, and import rules.
- [`time-weave-plan.md`](time-weave-plan.md): the product and technical plan (the source spec).
- [`docs/milestones`](docs/milestones/README.md): the plan broken into milestones, one PR each, with the architecture.
- [`docs/design`](docs/design/README.md): the locked screen designs.
- `docs/archive/`: superseded documents. Don't build from them.

## Development

Requires Node 22 (see `.nvmrc`) and npm.

```sh
npm ci            # install exactly the locked versions; also installs the Git pre-commit hook
npm run dev       # start the app at http://localhost:3000
npm run build     # production build
npm run start     # serve the production build
```

Run all four checks before every push (CI runs the same ones, with zero warnings allowed):

```sh
npm run format:check && npm run lint && npm run typecheck && npm run test
```

| Command                 | What it does                                         |
| ----------------------- | ---------------------------------------------------- |
| `npm run format`        | Format everything with Prettier                      |
| `npm run format:check`  | Check formatting without changing files              |
| `npm run lint`          | ESLint with `--max-warnings=0`                       |
| `npm run lint:fix`      | ESLint with autofix                                  |
| `npm run typecheck`     | TypeScript in strict mode, no emit                   |
| `npm run test`          | Vitest unit tests (including the lint fixture tests) |
| `npm run test:coverage` | Vitest with a V8 coverage report                     |

The import boundaries and the date and arithmetic bans are lint rules: see `eslint.config.mjs`
and `eslint-rules/`. A pre-commit hook (Husky and lint-staged) formats and lints staged files.
