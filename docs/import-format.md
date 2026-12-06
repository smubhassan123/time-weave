# Import format (M30)

Import a spreadsheet or JSON file from **Workspace → Import from a spreadsheet or JSON** (`POST /author/imports`, plan §7.8). This page is the reference for what a file may hold.

**What an import does**

- Everything arrives as **drafts** and goes through the same validation and checks as a manual edit: the import builds one workspace edit (`create_*` and `save_*` operations) and saves it the way every other edit is saved. The workspace check after it is part of the report.
- **All or nothing.** If any row has an error, nothing is written, and the report lists every error with its section, row, and column. Fix the file and choose it again.
- **Re-importing the same file changes nothing.** Each record in the file is compared with the current version of the record it matches. Only records that differ get a new version; if none differ, no edit is written and the report says "Nothing changed".
- **Records the file does not mention are left alone.** An import never archives, removes, or un-readies anything, and an existing record keeps its readiness (`ready` stays ready, `draft` stays draft). New records are drafts; mark them ready on their pages or in "Changed since release".
- **A field the file leaves out keeps its current value** (a new record gets the default). A field given empty (an empty CSV cell, or `null` in JSON) clears it.

## Limits

| Limit | Value |
|---|---|
| File text | 2,000,000 characters (about 2 MB) |
| Records in one file | 5,000 (a CSV row or a JSON item each) |
| Formats | `.json` and `.csv` (comma, semicolon, or tab separated; UTF-8, with or without a byte order mark) |

The browser reads the file as text and sends `{ "fileName", "format": "json" | "csv", "text" }` to `POST /author/imports`. The limits are `IMPORT_LIMITS` in `src/shared/model/author-import.ts`.

## JSON files

One object with up to seven lists. Every list is optional, and the lists are imported in this order: `sources`, `entities`, `events`, `participations`, `rules`, `paths`, `comparisons`. A record may point at records in the same file or already in the workspace.

```json
{
  "sources": [{ "sourceId": "…uuid…", "kind": "book", "title": "Sīrat Rasūl Allāh", "author": "Ibn Isḥāq" }],
  "entities": [{ "slug": "ali", "entityType": "person", "names": { "english": "ʿAlī ibn Abī Ṭālib", "ism": "ʿAlī" } }],
  "events": [{ "slug": "badr", "title": "Battle of Badr", "kind": "duration", "body": "Led by [[ʿAlī]]." }],
  "participations": [{ "entity": "ali", "event": "badr", "roleKey": "combatant" }],
  "rules": [
    {
      "ruleId": "…uuid…",
      "rule": { "kind": "endpoint_date", "x": { "eventId": "ali-lifespan", "endpoint": "start" }, "date": { "calendar": "gregorian", "year": 598, "to": { "year": 603 } } }
    }
  ],
  "paths": [
    {
      "slug": "the-road-to-badr",
      "title": "The road to Badr",
      "perspective": "ali",
      "steps": [{ "event": "ali-lifespan", "endpoint": "start", "note": "Born in **Mecca**." }, { "event": "badr" }]
    }
  ],
  "comparisons": [{ "slug": "two-lives", "title": "Two lives", "entities": ["ali", "abu-bakr"] }]
}
```

A misspelled field is an error, never ignored. Reading paths and featured comparisons hold lists (steps, lives), so they are **JSON only**: a CSV file with a `pathId` or `comparisonId` column is refused.

## CSV files

One kind of record per file, one record per row, the header in row 1. The columns are the same as the JSON fields. Which kind a file holds is read from its header, by the first of these columns present:

| Header has | The file holds |
|---|---|
| `ruleId` | rules |
| `sourceId` | sources |
| `roleKey` | participations |
| `entityType` | entities |
| `title` | events |

Cells:

- **Lists** (`aliases`, `sourceIds`) are separated by `;`.
- **Booleans** (`isOngoing`, `impliedRulesEnabled`) are `true` or `false`; **numbers** (`editorialOrder`) are whole numbers.
- **`rule`** holds the rule as JSON (quote the cell and double its quotes).
- **Name parts** are columns `names.english`, `names.arabic`, `names.transliteration`, `names.ism`, `names.nasab`, `names.kunya`, `names.laqab`, `names.nisba`.
- An empty cell clears a text field (`summary`, `about`, `body`, `titleAr`, `author`, `locator`, `url`, `note`, `headline`, `narrative`, `roleLabel`, `honorificKey`) and clears a list; for every other column it is the same as leaving the column out.
- Row numbers in the report are spreadsheet rows (the header is row 1).

## Records

### `sources`

| Field | Notes |
|---|---|
| `sourceId` | **Required.** A uuid; sources have no other key, and a row without one is an error. A source is never matched by its title. |
| `kind` | `book`, `article`, `video`, `web`, or `other`. Required for a new source. |
| `title` | Required for a new source. |
| `author`, `locator`, `note` | Text. |
| `url` | Must start with `http://` or `https://`. |

### `entities` (people, polities, groups)

| Field | Notes |
|---|---|
| `entityId`, `slug` | At least one. See "Matching". A new entity without a `slug` gets one made from its English name. |
| `entityType` | **Required.** `person`, `polity`, or `group`. It cannot change for an existing entity. |
| `names` | An object of name parts: `english` (required for a new entity; it is the display name), `arabic` (Arabic script), `transliteration`, and, for a person only, `ism`, `nasab`, `kunya`, `laqab`, `nisba`. A name never contains an honorific. When `names` is given it replaces all the name parts. |
| `aliases` | List of other names. |
| `summary` | Plain text. |
| `about` | Markdown (see below): the person's About, which readers see on their page. `body` is the old name of this column: a file that has it is still read, as `about`, with a warning in the result (and an error if it gives both). |
| `isOngoing` | Only for entity types that can be ongoing (not a person). |
| `honorificKey` | `the-prophet`, `prophet`, `companion`, `companion-female`, or empty. |
| `imageryPolicy` | `default` or `allowed` (never `allowed` for a prophet). |
| `sourceIds` | Sources the entity cites. |

A new entity is created with its **lifespan event**, whose slug is the entity's slug and `-lifespan` (`ali-lifespan`). Give the entity's birth and death, or founding and end, as rules on that event (below).

### `events`

| Field | Notes |
|---|---|
| `eventId`, `slug` | At least one. |
| `title` | Required for a new event. |
| `titleAr`, `summary` | Text. |
| `body` | Markdown. |
| `kind` | `momentary` (the default) or `duration`. |
| `displayClass` | `event`, `period`, `phase`, `tenure`, or `residence`. Defaults to `event` for a momentary event and `period` for a duration. An entity's own lifespan event cannot be imported here. |
| `look` | A page look key; `default` if left out. |
| `sourceIds` | Sources the event cites. |

Places are not imported: an event's place is kept as it is.

### `participations`

| Field | Notes |
|---|---|
| `entity`, `event` | **Required.** An id or a slug of a record in the file or the workspace. |
| `roleKey` | **Required.** A role that exists and is not archived. |
| `roleLabel`, `headline` | Text; a headline is at most 200 characters. |
| `narrative` | Markdown, with the account field's tools (below). |
| `editorialOrder` | Whole number. A new participation goes after the event's others. |
| `impliedRulesEnabled` | `true` by default. |
| `sourceIds` | Sources the participation cites. |

### `paths` (reading paths)

| Field | Notes |
|---|---|
| `pathId`, `slug` | At least one. See "Matching". A new path without a `slug` gets one made from its title. |
| `title` | Required for a new path. |
| `summary` | Plain text. |
| `perspective` | The entity (an id or a slug) whose eyes the whole path is read through; `null` for no one in particular. |
| `steps` | The steps in reading order; **when given, they replace all the steps of an existing path.** Positions are the order of the list. A path with no `steps` keeps the ones it has. |

A step is:

| Field | Notes |
|---|---|
| `event` | **Required.** An id or a slug. |
| `endpoint` | `start` (a birth or founding) or `end` (a death or end) of an entity's **lifespan event**; leave it out for the whole event. Any other event has no endpoint to choose. |
| `note` | Markdown, with the path note's tools (the same as an account's; see below). |
| `perspective` | An entity (an id or a slug) this step is read as, instead of the path's; `null` goes back to the path's. |
| `itemId` | Optional. The step's stable id, which readers' saved places refer to. |

A step keeps its id when the file is imported again: it is matched on `itemId`, else on the first step of the path with the same event and endpoint that no other step has matched. So reordering the steps in a file keeps every step's id, its note, and its perspective (a field the step leaves out keeps what the matched step has). A step that matches none is new. The order of the steps adds no timing rule.

### `comparisons` (featured comparisons)

| Field | Notes |
|---|---|
| `comparisonId`, `slug` | At least one. A new comparison without a `slug` gets one made from its title. |
| `title` | Required for a new comparison. |
| `summary` | Plain text. |
| `entities` | **Required for a new comparison.** The lives in lane order, each an id or a slug; one is compared once. |
| `mode` | `lanes` (the default) or `merged`. |
| `window` | The window the weave opens on, written like a rule's date (see below): `{ "calendar": "hijri", "year": 1, "to": { "year": 10 } }`. It must give a bound (an approximate date with no tolerance cannot open a weave). `null` lets the app choose. |
| `displayCalendars` | A list of `hijri` and `ce`, the first leading; `["hijri", "ce"]` by default. |

### `rules`

| Field | Notes |
|---|---|
| `ruleId` | **Required.** A uuid; rules have no other key. |
| `rule` | A rule of the rule editor (`before`, `after`, `starts_before`, `at_or_before`, `same_time`, `meets`, `contained_in`, `gap`, `duration`, `endpoint_date`, `age_at_event`, `calendar_years_after`; plan §5.8) with the changes below. |
| `sourceIds` | Sources the rule cites. |

In a rule, **an event is an id or a slug** (`x`, `y`, `eventId`, `lifespanEventId`). To date a person's birth or death, use the entity's lifespan event: `{ "eventId": "ali-lifespan", "endpoint": "start" }` is the birth and `"endpoint": "end"` the death.

In an `endpoint_date` rule, and in a comparison's `window`, **`date` is written as the parts known**, and is turned into a window by the same code as the editor's date fields (the calendar module). A date is never given a bound the sources do not give:

```json
{ "calendar": "hijri", "year": 2, "month": 9 }
{ "calendar": "gregorian", "year": 570, "era": "ce" }
{ "calendar": "gregorian", "year": 568, "to": { "year": 572 } }
```

`calendar` is `gregorian`, `julian`, or `hijri`. The precision is the parts given (year, then month, then day). `to` makes it "between these dates". `era` is `ce` (the default) or `bce` for the solar calendars. `approximate`, `toleranceYears`, `intercalationUncertain`, and `intercalationDays` mean what they do in the editor. `note` is the author's own wording of the date ("Rabīʿ al-Awwal, in the Year of the Elephant"), shown to readers beside it; it moves no dates.

## Matching: re-importing updates, never duplicates

| Record | Matched on |
|---|---|
| Entity | `entityId`, else `slug`. If both are given they must name the same record. |
| Event | `eventId`, else `slug`. |
| Participation | the entity, the event, and the `roleKey` (each entity or event as an id or a slug). |
| Source | `sourceId`. |
| Rule | `ruleId`. |
| Reading path | `pathId`, else `slug`. If both are given they must name the same record. |
| Featured comparison | `comparisonId`, else `slug`. |
| Step of a path | `itemId`, else the event and endpoint, in order (see "`paths`"). |

- A record that matches is updated (a new version), or left alone if the file says what it already says. A record that matches nothing is new; a new entity or event without an id gets a fresh one, and its slug is kept for later imports.
- An id is tried before a slug, since an id is also a valid slug.
- A record that matches an **archived** record is an error. An existing path or comparison keeps its readiness (new ones are drafts), and its `slug` never changes. A slug or id that names a record of another type, or an entity's lifespan event, is an error.
- Ids and slugs already used are never reused for another record.

## Markdown in rich-text columns

`about` (entities), `body` (events), `narrative` (participations), and a step's `note` (reading paths) are written in Markdown and stored as schema JSON, with the same tools the editor offers the field (plan §7.9):

| Markdown | Story (`about`, `body`) | Account (`narrative`) and step `note` |
|---|---|---|
| `**bold**`, `*italic*` | yes | yes |
| `[[Name]]` | a mention when it resolves | a mention when it resolves |
| `##` and `###` headings | yes | a paragraph of its words |
| `-` and `1.` lists (a nested list joins its parent) | yes | one paragraph per item |
| `>` quotation | a quotation, its words as plain text | a paragraph of its words |

Markdown the field has no tool for **keeps its words as plain text, as pasting does**, and is not an error: a link keeps its text (never its address), a code span or block, a heading of another level, and a table row become plain text, and raw HTML tags and horizontal rules are dropped. Images are not imported.

**`[[Name]]`** becomes a mention when **exactly one** entity of the workspace or the file has that name, matched like the editor's picker and search (accents, `ʿ`, and case do not matter) on every name form: display name, aliases, and name parts. When no entity or more than one has the name, the text `[[Name]]` stays in the text, the row is imported, and the name is listed on the import report ("N rows need fixing") with a link to the record. The attention list reports `[[Name]]` text once the record is ready (FU-101).

## The starter dataset

`data/starter-dataset.json` is the plan's starter list (§11.8): eleven people, seven polities and groups, and the events from the Year of the Elephant to Yarmouk and al-Qādisiyyah, with the four caliphates' tenures. Dates are the widest windows the sources agree on, to the year or the month, and a date the sources do not give is left out (Ḥamzah's birth, the start of the Byzantine Empire, every date of Quraysh, Aws, and Khazraj). It is a **sample the author edits**: the final list is the author's. Import it from the workspace screen like any other file.
