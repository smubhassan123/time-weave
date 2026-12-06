# M63 — Weaves as a playground, and Compare with…

[← M62](m62-life-cards-and-all-lives.md) · [All milestones](README.md) · [M64 →](m64-weave-canvas-layout.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, server | 5 | M39, M43, M44 |

**Summary:** The Weaves page lets a reader pick lives and open the canvas straight away, and the Compare picker matches M4.

From the reader-screen review (item 12 and feedback 1, Mubashir, 2026-12-06): today /weaves is one sentence when the author has featured no weaves, with no way to start one.

**Scope**
- **One life picker** (shared by /weaves and Compare): a search box over every life (same normalizer as search), avatars, chips for the chosen lives, and a docked "Weave N lives together" button. Selection lives in the URL so it can be shared.
- **/weaves:** heading, the picker open on the page, then "Try one of these": suggested weaves made from the release itself (the pairs and groups that share the most events, from the comparison data, e.g. the Prophet ﷺ with Abū Bakr), then the author's featured weaves when there are any. Picking one life and pressing Weave opens the canvas with that life alone, and "+ Add a life" works from there.
- **Compare with… (M4):** the same picker, plus "In the event you were reading" and "Shared the most with" with their shared-count bars, and "All N others in …".
- Server: one cached read per release of the top shared pairs (from participations), used for the suggestions.

**Unit tests:** suggestions rank pairs by shared events and skip a pair with fewer than 3; the picker's URL round-trips; Weave with one life opens the canvas.

**Acceptance criteria**
- [ ] From the header, Weaves → pick two names → Weave opens the canvas with both, in two clicks after typing.
