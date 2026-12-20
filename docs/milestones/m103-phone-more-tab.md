# M103 — Phones: a More tab for the Qur’an, hadith and the rest

[← M102](m102-display-settings-phone.md) · [All milestones](README.md) · [M104 →](m104-phone-reading-bar.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M34, M55, M68, M69 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 4. On a phone the Qur'an, Hadith collections and How dates work pages cannot be reached from the navigation: the header's links are hidden under 720px and the bottom tab bar has only Home, Read, Weave and Search. After this milestone a fifth tab, "More", opens a sheet with every other part of the site. The Expo app will have the same tab.

**Scope**
- **Today.** `BottomTabs` (`src/client/components/bottom-tabs.tsx`, `TABS`) has four tabs; `site-header.module.css` hides `.links` under 720px. The footer has Sources and method, Privacy and Display settings, far down each page.
- **More tab.** A fifth tab, label "More", icon: three dots or a grid in the same line style as the others. Tapping it opens a `Sheet` (`src/client/components/sheet.tsx`) titled "More" with rows (44px min, icon + label + ›):
  - Qur'an → `/latest/quran`
  - Hadith collections → the hadith index
  - How dates work
  - Sources and method
  - Privacy
  - Display settings (opens the existing settings sheet)
  - The older reader / older weave links are not listed.
- The More tab shows as current on the pages it lists (Qur'an and surah pages, hadith, How dates work, Sources, Privacy).
- Five tabs fit at 320px (label size may drop a step; no ellipsis).
- Keep the list of More items in one place (a constant beside `TABS`) so the app can mirror it.
- Web unchanged (header links stay).

**Out of scope:** the reading bar (M104); moving Search or other tabs.

**Unit tests**
- `BottomTabs` renders five tabs; More opens a sheet with the six rows and their hrefs.
- `isCurrent` marks More on `/latest/quran`, `/r/1/quran/8`, `/r/1/hadith`, `/how-dates-work`.

**Acceptance criteria**
- [ ] On a 375px phone, Qur'an, Hadith collections and How dates work are each two taps from any page with the tab bar.
- [ ] The tab bar fits at 320px without cut-off labels.
