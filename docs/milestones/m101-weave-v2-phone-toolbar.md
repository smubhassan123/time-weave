# M101 — Weave v2 on phones: a toolbar that fits

[← M100](m100-weave-v2-phone-rows.md) · [All milestones](README.md) · [M102 →](m102-display-settings-phone.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M85, M86, M89, M93 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 2. On a phone the weave's toolbar crams the life chips, "+ Add a life", "Years", a dark "Share" button and the View icon into one row: the second life's chip is cut to a sliver behind "Years", and "Share" looks like the page's main action (`img/phone-weave-pair.png`). There is also a large empty gap between the site header and the toolbar. After this milestone the toolbar fits a 320px phone with every chip readable.

**Scope**
- **Today.** `WeaveV2Toolbar` (`src/client/components/weave-v2-toolbar.tsx`, `.module.css`): one flex row: `LifeChips` (`.lives`, flex 1, scrolls sideways) with the add button, `WeaveV2Years` (`.years`), `ToolbarShare` (`weave/toolbar-share.tsx`), and the `ViewMenu`. Under 720px Weave | List and the way back move into the View menu.
- **Phone layout (under 720px): two rows.**
  - Row 1: the life chips, full width, scrolling sideways, "+ Add a life" as the last chip. No other control in this row, so chips are never covered.
  - Row 2: "Years" (shows the range when one is set, e.g. "570–610 CE"), then on the right Share and View as round icon buttons (44×44, accessible names "Share" and "View"). Share uses the quiet outline style of the other toolbar buttons, not the dark filled style.
  - Keep the toolbar's total height small (aim ≤ 104px); the canvas below takes the rest (`--above`).
- **The gap under the site header.** Remove the empty space between the header and the toolbar on phones (find where it comes from: header padding, the canvas frame's top margin, or the toolbar's padding) so the toolbar sits right under the header.
- "Everyone" mode (`?everyone=1`) gets the same row 2.
- Web (≥ 720px) unchanged.

**Out of scope:** the rows (M100); what the View menu holds beyond what it has now.

**Unit tests**
- The phone toolbar renders the chips in their own row and Years/Share/View in a second row (CSS scan or DOM order with classes).
- Share and View have accessible names and a 44px minimum size on phones (CSS scan like `spacing.test.ts`).

**Acceptance criteria**
- [ ] At 375px and 320px, with 2 and 5 lives, every chip's name can be read by scrolling the chip row, and nothing overlaps.
- [ ] Share no longer looks like the main action.
- [ ] No large empty band between the site header and the toolbar.
