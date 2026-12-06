# M56 — Passages on the weave

[← M55](m55-passage-reader-pages.md) · [All milestones](README.md) · [M57 →](m57-passage-import.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M55, M39, M41, M47 |

**Summary:** Show on the timeline when verses were revealed and hadith were said.

**Scope**
- An event mark with linked passages carries a small passage marker; the event pane opened from the weave (W4) lists its passages.
- A "Revelation" band, off by default and turned on from the weave's filters, places every Quran passage at its event's time, using the event's uncertainty marks; the same for hadith. A verse placed only in the Meccan or Medinan phase shows as a faint span across that era, not as a point. Dense stretches aggregate with the M47 rules.
- The reading line's life-at-a-moment panel lists passages revealed in its window.
- The weave URL keeps the band's state, so shared links show it.

**Unit tests:** a passage takes its event's window; a passage linked to two events appears twice; the band aggregates like other dense marks.

**Acceptance criteria**
- [ ] With the band on, a reader sees Surat al-Ahzab 33:9–10 at the Battle of the Trench and opens it from there.
