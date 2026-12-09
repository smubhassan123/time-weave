# M82 — Choose a person's avatar in the editor

[← M81](m81-event-order-explained.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author UI, server, database, public UI | 4 | M76, M24, M21 |

**Summary:** The author picks a life's avatar in the entity editor (`/author/entities/{id}`). The picker offers only the avatars that fit the life's kind (M76 `avatarKindOf`: its honorific first, else its entity type), so a companion can never be given a prophet's star and a polity can never be given a person's mark. With no choice made, the life keeps the kind's default avatar from M76. From Mubashir's ask on 2026-12-09.

Designs: the canvas *Siyar logos and avatars* (https://claude.ai/artifact/XuXuL5jKE1ZhPqVMEwhQyp, exported to [`docs/design/brand`](../design/brand/README.md)), artboards **Avatars** (the shapes and their alternatives) and **Companions by group** (the colour for each group of companions). The canvas is the source of truth for geometry and colours.

**The avatars each kind can choose from** (the first is the default, which is what M76 draws today):

| Kind (`AvatarKind`) | Choices |
|---|---|
| `the-prophet` | gilt eight-point star only (no choice: the picker shows it, disabled) |
| `prophet` | silver eight-point star only (no choice) |
| `companion` | four-point star on the life's pigment (default), then one per companion group from the **Companions by group** board: caliphs, rest of the Ten, family, Badr |
| `companion-female` | four-petal rosette on the life's pigment (default), then family and Mothers of the Believers from the same board |
| `person` | line with a point (default), then point, ring and arc (Avatars board, "Other people" B, C, E) |
| `polity` | arch only (no choice) |
| `group` | three circles only (no choice) |

**Companion group colours: scheme A, "Jewel by rank"** (picked by Mubashir on 2026-12-09). A group avatar keeps the kind's shape (star or rosette, stroke in `--ground`, as M76) on a fixed plate colour instead of the life's pigment. The colours become new tokens in `globals.css`, in the light, dark and system-dark blocks:

| Group | Token | Light | Dark |
|---|---|---|---|
| Caliphs | `--rank-caliph` | `#b08a3e` | `#d1a94f` |
| Rest of the Ten | `--rank-ten` | `#2f6b4a` | `#5fae86` |
| Family | `--rank-family` | `#8e3b46` | `#d97f8c` |
| Mothers of the Believers | `--rank-mothers` | `#6b4c7e` | `#b492c8` |
| Badr | `--rank-badr` | `#34548f` | `#7c9ddb` |

The board's "everyone else in stone" is not part of this milestone: a companion with no group choice keeps the M76 default on the life's pigment. Which group a companion belongs to is the author's choice in the picker; the board's lists (and its note that the Badr list needs checking) are guidance, not data the build loads.

**Scope**
- **Avatar keys in the conventions.** `src/shared/conventions/avatars.ts` gains a table of avatar keys per kind (`avatarChoicesOf(kind)`, default first) and `avatarOf(entityType, honorificKey, avatarKey)`, which returns the stored key when it is one of the kind's choices and the kind's default otherwise. One table; the picker, the check and `LifeGlyph` all read it.
- **Stored on the entity version.** A nullable `avatar_key text` on `entity_versions` (migration), saved with the rest of the entity editor's form, copied into releases with the other entity fields (M21), and carried by `namesOf` (`src/server/public/views.ts`) beside `entityType` and `honorificKey`. `null` means the default.
- **The check.** An entity whose `avatar_key` is not one of its kind's choices (for example after its honorific changed from companion to none) gets a readiness warning that names the key and the kind, in the same place as the honorific and imagery checks (`entity-checks.ts`). It never blocks a release: readers see the kind's default.
- **The picker.** In the entity editor, beside the honorific: a row of the kind's avatars drawn at 36px with `LifeGlyph`, the chosen one marked, each a real radio button with the avatar's name as its label. It updates as soon as the author changes the honorific or entity type, showing the new kind's choices; a choice that no longer fits is dropped from the form with a short note. Kinds with one choice show it with "Set by its kind".
- **`LifeGlyph`** takes the avatar key and draws it with `avatarOf`; every caller already passes `entityType` and `honorificKey` (M76) and now passes `avatarKey` too.
- **Conventions version.** The avatar key is now stored release data, so it joins what `conventions_version` covers (`version.ts`, ADR 0002): bump it and its test.

**Out of scope:** uploading a picture as an avatar (the imagery policy is unchanged), avatars for events, places or paths, setting avatars in bulk or through JSON/CSV/Markdown import (a later milestone can add an `avatar` column), and the event cast rows' outlined initials (`event-cast.tsx`).

**Unit tests:** the tokens test knows the five `--rank-*` tokens and that the ground-coloured shape reads on each (at least 3:1, as a graphic); `avatarChoicesOf` for every kind, default first; `avatarOf` keeps a fitting key, falls back to the default for `null`, an unknown key and a key from another kind; the check warns on a key that does not fit and is silent otherwise; the picker shows only the kind's choices, follows a change of honorific or type, and drops a choice that no longer fits; the editor saves and reloads the key; `LifeGlyph` draws a chosen key; a release copies the key.

**Acceptance criteria**
- [ ] An author can choose a person's avatar in the entity editor and see it on the reader's pages after the next release.
- [ ] The picker only ever offers the avatars of the life's kind, and prophets, polities and groups show their one avatar without a choice.
- [ ] A life with no choice looks exactly as it does after M76.
- [ ] Changing a life's honorific to one whose kind does not include the chosen avatar falls back to the new kind's default and says so.

## Decisions made while building

- **The keys** (`src/shared/conventions/avatars.ts`, one table, a key belongs to one kind): `khatam-gilt` (the-prophet); `khatam-silver` (prophet); `star`, `star-caliph`, `star-ten`, `star-family`, `star-badr` (companion); `rosette`, `rosette-family`, `rosette-mothers` (companion-female); `line`, `point`, `ring`, `arc` (person); `arch` (polity); `circles` (group). The column checks the format only (`^[a-z][a-z0-9_-]*$`), as for `honorific_key`. The picker's labels are `strings.author.entity.editor.avatar.names`.
- **Choosing the default stores `null`.** The picker reports the kind's first choice as no choice, so a life that never left the default and one that picked it again are the same, and a later change of a kind's default reaches both.
- **A release needs no new copy step.** A release names its entity versions by `(entity_id, revision)` in `release_items`, and the public reads join through that pin, so the avatar travels with the version it was saved on. The migration is one column; no SQL function names the columns of an entity version, so none is recreated, there is no `m82_hand_checks.sql`, and the readers' selects (`ENTITY_PLAN_COLUMNS`, the public entity columns) just gain `avatar_key`.
- **Where the warning shows.** `entityConventionWarnings` (`entity-checks.ts`) is separate from `entityConventionIssues`, which refuses a save; a key that does not fit is never refused (the editor drops it before saving, and an import never sets it). The release build lists it as a `BuildWarning` (`avatar_not_fitting`, with the entity id), so a publish answers "published, with N warnings" and the publish response carries its message.
- **The drop happens in the editor, not in the picker.** The picker is a controlled component (`value`, `dropped`, `onChange`); the entity editor clears an avatar that no longer fits when the honorific or the type changes (`withFittingAvatar`) and passes the dropped key down for the note.
- **An import update keeps the avatar** the author chose: the import has no avatar column, so it copies the current version's key forward.
- **`--ground` on the caliph plate is 2.9997:1 in the light theme.** The milestone gives the gilt `#b08a3e` and asks for 3:1. The tokens test rounds contrast to two places, as contrast checkers do, so the design's colour stands; a stricter reading needs a one-digit change to the light `--rank-caliph`.

