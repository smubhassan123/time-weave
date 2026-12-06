# M60 — Dates, names, and the app name "Siyar"

[← M59](m59-reading-order.md) · [All milestones](README.md) · [M61 →](m61-spacing-and-shared-layout.md)

| Module | Plan phase | Depends on |
|---|---|---|
| shared (calendar, strings), public UI | 5 | M34, M9, M10 |

**Summary:** One date label where the calendars agree, names and initials that read cleanly, and "Siyar" as the app's name.

From the reader-screen review (items 3, 15, 17 and the rename, Mubashir, 2026-12-06).

**Scope**
- **Dates printed twice:** before 1 AH the Hijri formatter has no words, so `labelDates`/`labelDateYears` (`src/shared/calendar/labels.ts`) return the CE words as `ah` too, and `DateLabel` shows both ("570 CE – 632 CE (570 CE – 632 CE)"). Return no Hijri words when there are none and render one label; the weave's reading-line words (`reading-words.ts`) follow. A range that crosses 1 AH ("608–623 CE") shows CE only rather than a mixed label.
- **"Born In 570 CE":** the life-at-a-glance line reads "Born in 570 CE" (the one-bucket wording drops its "In" after a verb).
- **App name:** every visible name of the app reads "Siyar": `strings.appName`, header wordmark, page titles, metadata and Open Graph, footer and info pages ("How Siyar works", "Siyar shows the uncertainty…"), the author shell, `robots`/manifest, README and docs headings. "Weave" stays wherever it is a verb or the canvas ("Weave in", "Weaves", "the weave"). Code identifiers, the repo name, cookies (`tw_reader`) and the database prefix `tw_` do not change.
- **Initials:** the life glyph is the Arabic name's first letter, else the first letter of the name in upper case, skipping ʿ, ʾ and other marks (no more "a" for al-ʿAbbās or "ʿ" for ʿUmayr).
- **Honorifics:** "رضي الله عنه" and similar forms after a name render as one non-breaking trailing span that never splits the name across lines.
- **Continue reading:** one separator between parts, none at the start of a line ("Muhammed ﷺ · 1 of 119 · Marriages…").
- **Passage references:** "Qurʾān 8:9 · al-Anfāl" and "Bukhārī 3992" on event pages and in search (closes FU-203); surah names use ʿ and ʾ ("Āl ʿImrān").

**Unit tests:** a pre-Hijra window gives no Hijri words; DateLabel renders one span then; glance wording; glyph rule for ʿ, ʾ, lowercase and Arabic names; the honorific span; the continue line joins non-empty parts; no "Time Weave" left in rendered pages (a test over strings).

**Acceptance criteria**
- [ ] No page shows a date followed by the same date in brackets.
- [ ] The header, tab title and footer say Siyar.
