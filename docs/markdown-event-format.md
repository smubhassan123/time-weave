# Markdown event format (M58)

Write events as one readable `.md` file and drop it on **Events → New event** ("Drop a .md file to fill this event"), or choose it with the **Choose file** button. The same file can also be chosen in **Workspace → Import**. This page is the template: a file that follows it drops in without errors. It is also what to give Claude along with a PDF, to get a file back.

- **One event in the file:** the new event form fills in, and **nothing is saved until you press Save**. You edit it like an event you typed. What the file named that the workspace could not match is flagged on the form (an unknown person, a role that is not one, a place that is not in the list), with a "+ New person" button for a person.
- **Several events in the file:** the page lists each event, what it would do (a new draft, or a match with an event already here), and any errors with their line numbers. **Add N events as drafts** saves them all as one edit (all or nothing; it can be undone from the workspace history), then lists a link to open each draft.
- **Dropping the same file again changes nothing.** Each event is found again by its `slug` and each date by an id made from it, so a second drop reports "matches an event already here". Change a field and drop it again, and the event is updated instead of duplicated.

The file is read like any other import (`docs/import-format.md`): the markdown is turned into the same records a JSON file holds, and then matched, checked, and reported by the same code. Everything arrives as a **draft**.

## The file

A file is one or more **sections**. Each section is an event: a **front matter** block between two `---` lines (YAML), then the story in markdown until the next section.

```
---
title: The first revelation
date: c. 610 CE
---
The story of the event, in markdown.

---
title: Another event
---
Its story.
```

- The first line of the file with text is a `---`. Text before it is an error.
- **A line with only `---` always starts the next section.** Do not use it as a horizontal rule in a story (the import drops rules anyway).
- Errors name a **line**: the line of the `---` that opens the event they are in.
- The front matter is YAML. Put a value in quotes when it has a colon followed by a space, or starts with a character YAML reads as something else (`"Ibn Kathīr: the beginning and the end"`). A field the format does not have is an error, not ignored.

## Front matter fields

| Field | Required | What it is |
|---|---|---|
| `title` | **yes** | The event's title. An event with no title is an error naming its line. |
| `slug` | no | The event's address: lowercase words joined by hyphens. If left out it is made from the title (`The first revelation` is `the-first-revelation`), so the same title is the same event on the next drop. Give a `slug` when two events could have the same title, or when the title has no Latin letters (it would be called `event`). |
| `kind` | no | `momentary` (the default) or `duration`. |
| `date` | no | When the event happened, or began: see "Dates". |
| `end` | no | When a `duration` event ended, in the same forms. An error for a moment. |
| `wording` | no | The source's own phrasing of the date (`the seventeenth of Ramadan`). It is shown to readers beside the date and moves no dates. It belongs to `date`. |
| `place` | no | The name of a place that already exists. See "Matching". |
| `summary` | no | One or two plain sentences. |
| `people` | no | Who was there and in what part: `Name: role`. See "People". |
| `sources` | no | The sources the event cites, each a title with an optional `locator`. See "Sources". |
| `passages` | no | Quran verses and hadith the event is tied to. See "Passages". |

A field the file leaves out keeps its current value for an event that already exists, and takes the default for a new one. Dates are never invented: **no `date` means no date.**

The **story** is the markdown under the front matter: the same markdown the import reads everywhere (`docs/import-format.md`, "Markdown in rich-text columns"): `**bold**`, `*italic*`, `##` and `###` headings, `-` and `1.` lists, `>` quotations, and `[[Name]]` mentions. A story with no text leaves the story as it is.

### Dates

`date` and `end` take either a **short text** or a **mapping**.

**Short text**: `c.` (optional, "about"), the **year** and its **era**, then optionally a **month** and a **day**:

| Written | Means |
|---|---|
| `2 AH Ramadan 17` | 17 Ramaḍān 2 AH (Hijri) |
| `2 AH Ramadan` | Ramaḍān 2 AH |
| `2 AH 9 17` | the same, with the month as a number |
| `2 AH` | the year 2 AH |
| `624 CE` | the year 624 CE (Gregorian) |
| `624 CE March 17` | 17 March 624 CE |
| `44 BCE` | 44 BCE |
| `c. 570 CE` | about 570 CE (approximate, with no tolerance: it bounds nothing until you give one on the form) |

`AH` is Hijri; `CE` and `BCE` are Gregorian. A month is a number from 1 to 12, or the calendar's own month name as the date fields show it (`Muḥarram`, `Ṣafar`, `Rabīʿ I`, `Rabīʿ II`, `Jumādā I`, `Jumādā II`, `Rajab`, `Shaʿbān`, `Ramaḍān`, `Shawwāl`, `Dhū al-Qaʿdah`, `Dhū al-Ḥijjah`; `January` to `December`), in any case and with or without accents (`ramadan`, `Dhu al-Qadah`). A month the calendar does not have, or a day that is not in the month, is an error.

**Mapping**: for a Julian date, a range, or a tolerance, write the parts the way a JSON import's date does (`docs/import-format.md`, `rules`):

```yaml
date:
  calendar: julian
  year: 622
  month: 7
  day: 16
end:
  calendar: hijri
  year: 5
  to:
    year: 6
```

`calendar` is `gregorian`, `julian`, or `hijri`; `era` is `ce` or `bce`; `to` makes it "between these dates"; `approximate`, `toleranceYears`, `intercalationUncertain`, `intercalationDays`, and `note` mean what they do in the editor.

A date is checked and bounded by the calendar module, like a date typed in the editor, so `30 February` is refused.

Each date becomes one timing rule on the event: a moment has one (`endpoint_date` with no endpoint), a `duration` has a start and, with `end`, an end. The rule's id is made from the event's slug and which date it is (`markdown-rule:{slug}:date`, `:start`, `:end`), so the same file always finds its rules.

### People

`people` lists who was there and in what role:

```yaml
people:
  - ʿAlī: Combatant
  - Abū Bakr: Companion
  - "Quraysh: Defeated"
```

Each is `Name: role`, written as a YAML mapping (`ʿAlī: Combatant`) or as a quoted string (`"Quraysh: Defeated"`).

- The **name** is matched exactly as `[[Name]]` is: on the display name, an alias, or any name part, ignoring accents, `ʿ`, and case. It must name **exactly one** person, polity, or group of the workspace. A new person is not made by a file.
- The **role** is a role's **label** (`Combatant`, `Stayed behind`, `Central figure`) or its key (`stayed-behind`), ignoring case and accents.

### Sources

```yaml
sources:
  - title: Sīrat Rasūl Allāh (the Life of the Messenger of God)
    locator: vol. 2, p. 12
  - Ibn Kathīr, al-Bidāyah wa-l-nihāyah
```

A source is a **title**, with an optional **`locator`** (where in the source: a page, a chapter), or just a title as text. The title is matched to a source of the workspace by its title (accents and case do not matter). Two sources with that title is an error. **A title that matches none makes a new source**, a book with that title and nothing else (add its author and link on the sources page). A file that names the same title twice makes it once. The locator is kept on this event's citation.

### Passages

```yaml
passages:
  - reference: 33:9-10
    relation: revealed_during
    arabic: يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ
    transliteration: yā ayyuhā alladhīna āmanū udhkurū niʿmata llāhi ʿalaykum
    meaning: Remember what God did for you when armies came against you.
    note: A short note, in markdown.
```

| Field | |
|---|---|
| `reference` | **Required.** A verse as `33:9` or `33:9-10`, a hadith as its collection and number (`Bukhari 3041`), as in `docs/import-format.md`. |
| `relation` | `revealed_during` (a Quran verse), `said_during` (a hadith), or `about` (either). `about` if left out. |
| `arabic` | **Required.** The Arabic text: a passage is its original, and one without it is refused. |
| `meaning` | **Required.** The meaning, in your own words: nothing is bundled. (It is the passage's `translation`.) |
| `transliteration` | For a Quran passage only. |
| `note` | Markdown, with the account field's tools. |

The passage is matched on its reference **exactly** (`33:9` and `33:9-10` are two passages). A passage the workspace already has is updated if the file says something different, and **keeps its links to other events**: the file adds its link to this event, and never removes another. A passage that two events of the file name is one passage, linked to both (the two must say the same).

A `>` quotation in the story with its Arabic and reference points at the passage whose reference it names (`> — Qur'an 33:9-10`), as in `docs/import-format.md`.

## Matching: what is found, and what is made

| In the file | Matched to | When there is no match |
|---|---|---|
| The event | its `slug` | a new draft event |
| `place` | a place by name (exact, accents and case ignored) | an error; a place is never made |
| A person in `people` | one person, polity, or group by name | an error (flagged on the form, if the file has one event) |
| A role | a role by label or key | an error (flagged on the form, if the file has one event) |
| A source | a source by title | a new book |
| A passage | a passage by reference | a new passage |
| A `[[Name]]` in the story | one entity by name | stays text, and is listed on the report |

An error in a file of several events refuses the whole file, and every error is listed with its line. In a file of **one** event, the same names are not errors: the form fills in and the person, the role, or the place is left for you to choose.

If the file's one event is already in the workspace, the page says so and links to it, and does not fill the form: to change an event that exists, drop the file in **Workspace → Import** (or in a file of several events), which updates it.

## Asking Claude for a file

When you give Claude a PDF and this page, ask for one `.md` file with one section for each event the PDF tells, and say:

1. Use only the front matter fields above; quote values that have a colon.
2. Give every event a `title` and a `date` only when the PDF gives one; keep the PDF's own phrasing in `wording`. Never guess a date.
3. Write each person as `Name: role` with a name the workspace has and a role from the roles list; put a person it does not have in the story as plain text.
4. Cite the PDF under `sources` with the page in `locator`.
5. Give a passage only with its Arabic and its meaning, copied from the PDF.

## A complete example

This file has three events. It is also a test: it is read against the starter dataset's people, roles, sources, and passages (with places named Mecca and Badr).

```markdown
---
title: The first revelation
slug: first-revelation-ibn-ishaq
date: c. 610 CE
wording: in Ramadan, in the cave of Ḥirāʾ
place: Mecca
summary: The first verses come to Muḥammad.
people:
  - Muḥammad: Participant
  - Khadījah bint Khuwaylid: Companion
sources:
  - title: Sīrat Rasūl Allāh (the Life of the Messenger of God)
    locator: vol. 1, p. 152
passages:
  - reference: 96:1-5
    relation: revealed_during
    arabic: اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ ۝ خَلَقَ الْإِنسَانَ مِنْ عَلَقٍ ۝ اقْرَأْ وَرَبُّكَ الْأَكْرَمُ ۝ الَّذِي عَلَّمَ بِالْقَلَمِ ۝ عَلَّمَ الْإِنسَانَ مَا لَمْ يَعْلَمْ
    transliteration: iqraʾ bi-smi rabbika alladhī khalaq. khalaqa l-insāna min ʿalaq. iqraʾ wa-rabbuka l-akram. alladhī ʿallama bi-l-qalam. ʿallama l-insāna mā lam yaʿlam.
    meaning: "Read, in the name of your Lord who created: created the human being from a clinging clot. Read, for your Lord is the most generous, who taught by the pen, taught the human being what he did not know."
---
## What happened

[[Muḥammad]] was alone in the cave when the first word came to him. He went home to [[Khadījah bint Khuwaylid]], who **comforted** him.

---
title: Badr, as Ibn Isḥāq tells it
slug: badr-ibn-ishaq
date: 2 AH Ramadan 17
wording: the seventeenth of Ramadan
place: Badr
summary: The first battle between the believers and Quraysh.
people:
  - Muḥammad: Leader
  - ʿAlī: Combatant
  - "Quraysh: Defeated"
sources:
  - title: Sīrat Rasūl Allāh (the Life of the Messenger of God)
    locator: vol. 2, p. 12
  - Ibn Kathīr, al-Bidāyah wa-l-nihāyah
---
The two armies met at the wells of Badr.

- *Few* in number, the believers faced a larger army.
- [[ʿAlī]] fought in the first duels.

> God did help you at Badr, when you were few and weak. So be mindful of God, that you may give thanks.
> وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ وَأَنتُمْ أَذِلَّةٌ ۖ فَاتَّقُوا اللَّهَ لَعَلَّكُمْ تَشْكُرُونَ
> — Qur'an 3:123

---
title: The digging of the trench
kind: duration
date: 5 AH Shawwāl
end:
  calendar: hijri
  year: 5
  month: 11
people:
  - Muḥammad: Leader
  - Abū Bakr al-Ṣiddīq: Companion
sources:
  - Ibn Kathīr, al-Bidāyah wa-l-nihāyah
passages:
  - reference: 33:9-10
    relation: revealed_during
    arabic: يَا أَيُّهَا الَّذِينَ آمَنُوا اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ إِذْ جَاءَتْكُمْ جُنُودٌ فَأَرْسَلْنَا عَلَيْهِمْ رِيحًا وَجُنُودًا لَمْ تَرَوْهَا وَكَانَ اللَّهُ بِمَا تَعْمَلُونَ بَصِيرًا ۝ إِذْ جَاءُوكُمْ مِنْ فَوْقِكُمْ وَمِنْ أَسْفَلَ مِنْكُمْ وَإِذْ زَاغَتِ الْأَبْصَارُ وَبَلَغَتِ الْقُلُوبُ الْحَنَاجِرَ وَتَظُنُّونَ بِاللَّهِ الظُّنُونَا
    meaning: "Remember what God did for you when armies came against you: He sent a wind and forces you could not see against them. They came at you from above and from below, when eyes grew wild and hearts rose to throats, and you thought many things of God."
---
The believers dug a ditch to the north of the city, and the armies of Quraysh could not cross it.
```

The dates, places, and wording of this example only show the format; check them against your sources.
