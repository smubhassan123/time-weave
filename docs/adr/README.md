# Architecture decision records

Decisions that every later milestone depends on. When an ADR disagrees with a milestone file, the milestones README, the plan, or the designs, the ADR wins (see [`AGENTS.md`](../../AGENTS.md) §1). A PR that changes a decision updates the ADR in the same PR.

| ADR | Decision |
|---|---|
| [0001](0001-stack.md) | The stack, and a chosen default for every open decision in plan §17. |
| [0002](0002-database-schema.md) | Every table, column, key, constraint, and index; where custom roles live; where each storage category is kept; which milestone creates each table. |
| [0003](0003-coordinates-and-ranges.md) | Time as exact seconds from a declared epoch (`numeric`), ranges as `numrange` with explicit inclusivity, and the codec contract. |
| [0004](0004-access-model.md) | Anonymous access is denied in the database; how the server reads released data; how the author is identified. |
| [0005](0005-testing.md) | Unit tests only, what is checked by hand, and what CI runs. |
| [0006](0006-password-only-authoring.md) | A password session is enough to edit (amends the `aal2` rule in 0004), granting author rights by email, and how the database dependency starts with the app. |
| [0007](0007-reader-analytics.md) | Cookieless reader analytics with PostHog, served through Siyar's own address; never on the author's pages (supersedes ADR 0001's analytics row for readers). |

## Format

Each ADR has four parts:

- **Status:** `Proposed` while its PR is open, `Accepted` once the author approves it, and `Superseded by NNNN` if a later ADR replaces it.
- **Context:** what forces the decision, and which documents it touches.
- **Decision:** what we do, stated so that a milestone can be built from it without guessing.
- **Consequences:** what this makes easy, what it costs, and which milestones must follow it.

ADRs are numbered in the order they were written and are never renumbered. To change a decision, write a new ADR that supersedes the old one, or edit the old one in a PR that says so.
