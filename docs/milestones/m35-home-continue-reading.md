# M35 — Home and "continue reading" (W1, M1)

[← M34](m34-design-system-shell.md) · [All milestones](README.md) · [M36 →](m36-read-one-life.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M32, M34 |

**Summary:** Home page and the reader-progress cookie behind "Continue reading" (W1, M1).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the home page: headline, "Continue reading" (from the reader cookie), "Start with a life" (people, empires, tribes), "How Time Weave works", featured weaves, and the author's tellings (reading paths). The reader-progress cookie: versioned with the MVP 2 schema (§12.2–§12.3), recording the last event read per life or path with its release id, read marks, and display settings, under the browser's size limit, with no tracking.

Featured weaves are read from the released `featured_comparisons` ([ADR 0002](../adr/0002-database-schema.md#featured-comparisons)).

**Unit tests:** cookie codec round-trip; a corrupt or old-version cookie resets cleanly; progress resolves after a new release by id; "Continue reading" hides when there is no progress.

**Acceptance criteria**
- [ ] A reader returns days later and "Continue reading" opens the same event.
- [ ] No reader data reaches the database.
