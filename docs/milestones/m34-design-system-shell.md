# M34 — Design system and public shell

[← M33](m33-cross-section-api.md) · [All milestones](README.md) · [M35 →](m35-home-continue-reading.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M4 |

**Summary:** Design tokens, fonts, public shell, and display settings (W12, M14).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** the design tokens from `docs/design/README.md` (ground, paper, ink, rubric, gilt, washes, night plate, thread pigments), Newsreader, Inter, and Amiri fonts, bidi isolation for Arabic names, the public header and navigation, responsive layout for web and mobile, localizable strings (English at launch), and the display settings panel (W12, M14): calendars, lunar or solar ages, honorific form, Arabic script.

**Unit tests:** token values match the design table; settings persist to the reader cookie and read back; Arabic names are wrapped in bidi isolation.

**Acceptance criteria**
- [ ] No sign-in prompt appears anywhere for readers.
