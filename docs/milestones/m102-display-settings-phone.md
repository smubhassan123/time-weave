# M102 — Display settings on phones: options that fit their buttons

[← M101](m101-weave-v2-phone-toolbar.md) · [All milestones](README.md) · [M103 →](m103-phone-more-tab.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M34, M69 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 3. In Display settings on a phone, the words of some options spill out of their buttons and over the help text: "AH, then CE", "CE, then AH", "peace and blessings be upon him" and "Match my device" (`img/phone-read-aa.png`). After this milestone every option's words sit inside its button at any phone width and text size.

**Scope**
- **Today.** `display-settings-button.tsx` renders each group as a `radiogroup` of `.option` buttons; under 720px (`display-settings-button.module.css`) they are a segmented control: one row (`flex-wrap: nowrap`), each `flex: 1`, `min-height: 44px`, `line-height: 1.2`. Long words wrap to two or three lines, and the text overflows the button instead of the button growing (find why: a fixed height, `align-items`, or the button's inner box).
- **Fix.** Buttons grow to fit their text (two lines at most at 375px with default text size), text centred; the row's buttons share one height (the tallest). If a group still does not fit in one row at 320px (the honorific group, three options with one long), stack that group's options as a vertical list of full-width rows (each 44px min) instead of a segmented row. Decide per group by its options, not by measuring at runtime.
- Check every group: Dates, Ages, After the Prophet's name, Names, Appearance, and any other the dialog has.

**Out of scope:** renaming options; new settings.

**Unit tests**
- CSS scan: phone `.option` has no fixed `height` and allows wrapping; the stacked variant exists for long groups.
- The honorific group renders as a list on phones (class or data attribute).

**Acceptance criteria**
- [ ] At 375px and 320px, no option's text crosses its button's edge or touches the help line below.
- [ ] The same with the browser's text size at 125%.
