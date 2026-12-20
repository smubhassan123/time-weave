# M106 — Weaves landing: "Add people or a period", lives before periods

[← M105](m105-in-this-life-phone.md) · [All milestones](README.md) · [M107 →](m107-weave-v2-tray-speed.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, strings | 5 | M85, M97 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 9. On the Weaves landing (`/weaves/v2`) the picker heading becomes "Add people or a period", Suggested weaves lists lives (pairs) before periods, and on phones the greyed "Show weave" button no longer floats over the suggestions before anything is picked (`img/phone-weaves.png`).

**Scope**
- **Heading:** `strings.weavesV2.peopleHeading` ('People or a period', `src/shared/strings/en.ts`) → "Add people or a period". Keep the search placeholder as it is.
- **Order:** `app/(public)/weaves/v2/page.tsx` builds `quickPeriods` and `pairs` and `WeavesV2Suggested` renders periods first. Render the suggested pairs of lives first, then the periods. Same on web and phone.
- **"Show weave" on phones:** today `weaves-v2-picker.module.css` fixes the button to the bottom (`position: fixed`, `bottom: var(--screen-bottom)`) even when nothing is picked, disabled, over the suggested cards. Show the fixed bar only once at least one life or a period is picked; before that, nothing floats. When shown, the page gets bottom padding so the last card is never under it.

**Out of scope:** which periods are suggested (M97 picks top-level periods; Mubashir published the period tidy-up on 2026-12-20, so the suggestions are now Before prophethood, the Meccan and Medinan periods and the caliphate of Abū Bakr).

**Unit tests**
- The landing renders the pairs before the periods.
- The phone show bar is absent with no picks and present with one.
- The heading string.

**Acceptance criteria**
- [ ] `/weaves/v2` reads "Add people or a period", and Suggested weaves starts with the pairs.
- [ ] On a 375px phone nothing floats over the suggestions until a life is picked.
