# M105 — Reader v2 on phones: a tidy In this life card

[← M104](m104-phone-reading-bar.md) · [All milestones](README.md) · [M106 →](m106-weaves-landing-order.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M78, M96, M104 |

**Summary:** Mobile web review (Mubashir, 2026-12-20; findings in `/mnt/project-files/mobile-web-review/findings.md`, pictures in `img/`). Part of polishing the phone site before a React Native / Expo app, so prefer designs that map to native screens and keep pure logic in `src/shared` where it is cheap to do so. Item 8. On a phone the In this life card looks broken in three places: period headings split into two columns ("THE MECCAN PERIOD" on the left, "· 608–623 CE · 23 events" on the right, each wrapping), the year column wraps ranges onto two lines ("570– / 630 CE"), and the folded period's list of chapters is cut off mid-line (`img/phone-read-lower.png`). After this milestone the card reads cleanly at 320–414px, on the page and in the reading bar's sheet (M104).

**Scope**
- **Today.** `in-this-life.tsx` / `.module.css`: `.header` (chevron, caption, `.meta`) in one row; `.row` grid `var(--year-width) var(--dot-size) 1fr` with `--year-width: 48px`; `.list` has `max-height: 440px; overflow-y: auto`, so on a phone the card is a small scroll box inside the page and its bottom edge cuts text mid-line; a folded period shows `.caption`, every chapter name joined by →.
- **Period header on phones:** the name on its own line (wrapping is fine), the years and count on a second line under it in the meta style. Chevron stays left, tappable area the whole header (44px min).
- **Years column:** wide enough for "570–630 CE" on one line, or show ranges in two parts stacked in a smaller size; never break inside a year range. Pick one, check with the widest real values, say which in the PR.
- **No inner scroll on phones:** drop the `max-height`/`overflow` on phones so the card grows with the page (inside M104's sheet, the sheet scrolls). Keep the inner scroll on the web if it is still wanted there.
- **Folded preview:** show at most three chapter names then "and N more" (strings), never clipped.

**Out of scope:** grouping rules (M96); the "Not placed in a chapter" content (data the author fixes).

**Unit tests**
- The folded caption lists at most three names plus "and N more".
- CSS scan: no `max-height`/`overflow` on `.list` under 720px; years do not wrap (`white-space: nowrap` or the stacked variant).

**Acceptance criteria**
- [ ] On a 375px phone, Muhammad ﷺ's In this life card shows each period heading with its years under it, every date on one line (or cleanly stacked), and no line cut off.
