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

One object with up to five lists. Every list is optional, and the lists are imported in this order: `sources`, `entities`, `events`, `participations`, `rules`. A record may point at records in the same file or already in the workspace.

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
  ]
}
```

A misspelled field is an error, never ignored.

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
- An empty cell clears a text field (`summary`, `body`, `titleAr`, `author`, `locator`, `url`, `note`, `headline`, `narrative`, `roleLabel`, `honorificKey`) and clears a list; for every other column it is the same as leaving the column out.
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
| `body` | Markdown (see below). |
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

### `rules`

| Field | Notes |
|---|---|
| `ruleId` | **Required.** A uuid; rules have no other key. |
| `rule` | A rule of the rule editor (`before`, `after`, `starts_before`, `at_or_before`, `same_time`, `meets`, `contained_in`, `gap`, `duration`, `endpoint_date`, `age_at_event`, `calendar_years_after`; plan §5.8) with the changes below. |
| `sourceIds` | Sources the rule cites. |

In a rule, **an event is an id or a slug** (`x`, `y`, `eventId`, `lifespanEventId`). To date a person's birth or death, use the entity's lifespan event: `{ "eventId": "ali-lifespan", "endpoint": "start" }` is the birth and `"endpoint": "end"` the death.

In an `endpoint_date` rule, **`date` is written as the parts known**, and is turned into a window by the same code as the editor's date fields (the calendar module). A date is never given a bound the sources do not give:

```json
{ "calendar": "hijri", "year": 2, "month": 9 }
{ "calendar": "gregorian", "year": 570, "era": "ce" }
{ "calendar": "gregorian", "year": 568, "to": { "year": 572 } }
```

`calendar` is `gregorian`, `julian`, or `hijri`. The precision is the parts given (year, then month, then day). `to` makes it "between these dates". `era` is `ce` (the default) or `bce` for the solar calendars. `approximate`, `toleranceYears`, `intercalationUncertain`, and `intercalationDays` mean what they do in the editor.

## Matching: re-importing updates, never duplicates

| Record | Matched on |
|---|---|
| Entity | `entityId`, else `slug`. If both are given they must name the same record. |
| Event | `eventId`, else `slug`. |
| Participation | the entity, the event, and the `roleKey` (each entity or event as an id or a slug). |
| Source | `sourceId`. |
| Rule | `ruleId`. |

- A record that matches is updated (a new version), or left alone if the file says what it already says. A record that matches nothing is new; a new entity or event without an id gets a fresh one, and its slug is kept for later imports.
- An id is tried before a slug, since an id is also a valid slug.
- A record that matches an **archived** record is an error. A slug or id that names a record of another type, or an entity's lifespan event, is an error.
- Ids and slugs already used are never reused for another record.

## Markdown in rich-text columns

`body` (entities and events) and `narrative` (participations) are written in Markdown and stored as schema JSON, with the same tools the editor offers the field (plan §7.9):

| Markdown | Story (`body`) | Account (`narrative`) |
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
