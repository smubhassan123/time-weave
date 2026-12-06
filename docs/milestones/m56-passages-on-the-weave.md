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
- [x] With the band on, a reader sees Surat al-Ahzab 33:9–10 at the Battle of the Trench and opens it from there.

**Settled while building**
- The URL parameter is `bands=revelation,hadith` (`weaveQuerySchema`, `hrefs.comparison`): each band named is on, in that order; none is the default and is no parameter, and a name that is not a band is off, so a link from a later version still opens. A repeated `bands=` is off too. The share section's "Whoever opens it sees" lists the bands that are on, and the link itself keeps the parameter.
- Two toggles in the weave's controls, "Revelation" (the Quran) and "Hadith", each a band of its own. Time runs down the page on every screen, so a band is a column after the lives (one lane wide, with its head in the row of lane heads), not a horizontal strip; the scale takes in the events a band that is on places, and the reading line holds its moment when a band is turned on or off.
- A band has a mark for each passage at each event it was revealed (Quran: `revealed_during`) or said (hadith: `said_during`) during, so a passage tied to two events is there twice. An `about` link places nothing. The mark is the event's own (`placeEvent`, shared with the lives' marks): the same window, open sides, hatching and word badges, no midpoint, and an event with no calendar bound has no mark. Its label is the reference ("33:9-10"), and the mark is a link to `/r/{n}/passages/{id}`. Crowded buckets are gathered by `groupDense` (M47), "N passages could fall in this period", and the labels are packed with the lives' (`placeLabels`).
- A passage placed in an era is one faint span for the era across the period event that defines it (the same window as its wash), with the era's passages listed under its button; a passage whose era the release has no period event for is not drawn.
- Every event that has a passage tied to it by any relation carries a small open-book marker on its mark, and the event pane lists the passages with the event page's sections (`Passages` of `ReadingArticle`): "Revealed in this event", "Said in this event" and "Passages about this event".
- The reading line's panel lists, whether or not a band is on, the passages whose event (revealed or said during), or whose era's event, could fall in its window: an event's window, the day, or the span of a year. Each links to its passage; the first six are listed.
- The data (`WeavePassages`: every released passage, the events they are placed at with their timing and date notes, and the ids of events with any passage) is read by `getWeavePassages` for the whole release, whichever lives are selected, as part of `getWeave`; FU-204 says when to read it only if a band is on.
