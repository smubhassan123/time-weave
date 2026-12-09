# M76 — Logo and avatars for each kind of life

[← M75](m75-current-revisions-and-columns.md) · [All milestones](README.md) · [M77 →](m77-reader-v2-page.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI, author UI, server | 4 | M62, M66 |

**Summary:** The app gets its logo, and every life gets an avatar that says what kind of life it is, replacing the round mark with a first letter (`LifeGlyph`). Designs chosen by Mubashir on 2026-12-09 in the canvas *Siyar logo options* (artboards Main and Avatars, https://claude.ai/artifact/XuXuL5jKE1ZhPqVMEwhQyp). The canvas is the source of truth; the geometry below is copied from it.

**Logo: option 01 "Shared moment"** (chosen "for now"). Three life threads meet at one gilt dot. In a 96×96 box: thread 1 `M6 22 C30 22 34 48 48 48 C62 48 66 22 90 22`, thread 2 `M6 48 H90`, thread 3 `M6 74 C30 74 34 48 48 48 C62 48 66 74 90 74`, each stroke 5 with round caps and joins in `--thread-1`, `--thread-2`, `--thread-3`; a gilt circle (`--gilt`) at 48,48 r 7. Beside it the word "Siyar" (`strings.appName`) in Newsreader 500, as today.
- The mark replaces nothing else: it goes before the name in the site header and in the author shell's brand.
- **Favicon:** the same mark as `src/app/icon.svg` (Next.js file convention), with the light palette's colours written in (a favicon cannot read CSS variables), on a transparent ground. An `apple-icon` is out of scope.

**Avatars** (viewBox `0 0 52 52`, a full circle as the plate, shapes on top). Decoration only (`aria-hidden`), as `LifeGlyph` is now. Which avatar a life gets:

| Kind | Chosen by | Plate | Shape (stroke, round caps/joins) |
|---|---|---|---|
| The Prophet ﷺ | honorific `the-prophet` | `--night-plate`, fixed | eight-point star: square `M15.3935 15.3935 H36.6065 V36.6065 H15.3935 Z` and diamond `M26 11 L41 26 L26 41 L11 26 Z`, stroke 2.4 in `--gilt`; gilt dot r 3.2 at the centre |
| Other prophets | honorific `prophet` | `--night-plate`, fixed | the same star and dot in silver (new token `--silver`: `#c3c8d1` light, `#d4d9e1` dark) |
| Companions | honorific `companion` | the life's thread pigment (`toneOf(id)`, unchanged) | four-point star `M26 11 L30 22 L41 26 L30 30 L26 41 L22 30 L11 26 L22 22 Z`, stroke 2.4 in `--ground` |
| Female companions | honorific `companion-female` | thread pigment | four petals: ellipse cx 26 cy 17 rx 4.6 ry 8.5 rotated 0/90/180/270° about 26,26, stroke 2.2 in `--ground`; a `--ground` dot r 2.6 at the centre |
| Other people | entity type `person`, any other or no honorific | thread pigment | a line `M12 26 H40`, stroke 2.6 in `--ground`, and a `--ground` dot r 4 at the centre |
| Polities | entity type `polity` | thread pigment | arch `M17 38 V27 C17 20 22 16 26 11 C30 16 35 20 35 27 V38` and base `M12 38 H40` at stroke 2.4, gate `M23 38 V30 C23 27.5 24.5 26 26 24.5 C27.5 26 29 27.5 29 30 V38` at stroke 2, all `--ground` |
| Groups | entity type `group` | thread pigment | three circles r 7.5 at (26,19.5), (19.5,30.5), (32.5,30.5), stroke 2.2 in `--ground` |

The honorific decides first (an entity with a prophet or companion honorific is drawn by it whatever its type); without one, the entity type decides. The avatar scales with `--glyph-size` as today (strokes scale with it).

**Scope**
- One shared rule `avatarKindOf(entityType, honorificKey)` in `src/shared/conventions` (next to the honorifics), returning one of the seven kinds; an unknown honorific key falls back to the type. `LifeGlyph` takes `id`, `entityType` and `honorificKey` (no more `name`/`arabic`) and draws the SVG for the kind. No second avatar component: every caller (life card, life picker, life switcher, person hero, person sections, search results, and any other) uses `LifeGlyph`.
- The data each caller reads carries `entityType` and `honorificKey` where it does not yet (release reads, search results, the author preview's in-memory release). Search results that are not lives keep whatever they show today.
- `initialOf` stays where other code still uses it (`person-name.tsx`); remove it only if nothing else does.
- A `--silver` token in `globals.css` for light, dark and the system-dark block, with the tokens test updated.
- The logo as one component (`SiyarMark`) used by the site header and the author shell, plus `src/app/icon.svg`.

**Out of scope:** pictures of people (imagery policy unchanged), other logo options, an apple-touch icon or social image, changes to the weave's thread colours.

**Unit tests:** `avatarKindOf` for every honorific and every entity type, honorific over type, an unknown honorific falling back to the type; `LifeGlyph` renders the right shape for each kind (a distinguishing attribute such as the star's path or the petals), the night plate for prophets and the thread pigment for others, and stays `aria-hidden`; the site header and author shell render the mark; the tokens test knows `--silver`; `icon.svg` exists and uses no CSS variables.

**Acceptance criteria**
- [ ] Every place that showed a first-letter glyph shows the avatar for the life's kind.
- [ ] The Prophet ﷺ and other prophets always have the night plate, never a thread pigment.
- [ ] The header of the public site and of the author workspace show the logo before "Siyar", in light and dark.
- [ ] The browser tab shows the logo as its icon.

## Decisions made in the build

- **`SiyarMark` replaces the old `Logo` everywhere, not only in the two places the scope names.** The site header already had a small two-rule logo (`Logo` in `site-header.tsx`), also used by the reading bar and the weave toolbar. Keeping it beside the new mark would be two logos, so `SiyarMark` replaces it in all three and the old component and its CSS are gone. This is the one place the build goes beyond "the mark replaces nothing else"; the milestone's own line is about not replacing other things (the name text, the avatars).
- **The author shell puts the mark on a ground-coloured plate.** The shell's bar is `--ink`, and the thread colours (`--thread-1` on ink is about 2:1) do not read on it in either appearance. A small `--ground` rounded plate behind the mark keeps the designed colours legible, and the bar is unchanged.
- **Sizes come from `--mark-size`, as avatars come from `--glyph-size`.** `SiyarMark` is 28px unless the page sets it (30px in the site header, 24px on the author plate), so the mark follows no font size.
- **The avatar kind is a union of the honorific keys and the entity types** (`AvatarKind = HonorificKey | EntityType`). `avatarKindOf` parses the key with `honorificKeySchema`, so an unknown key falls back to the type with no second list of keys. `src/shared/conventions/avatars.ts`, exported by the index.
- **`conventions_version` is not bumped.** ADR 0002 and `version.ts` list what the version covers (roles, name schema, honorific keys and display forms, imagery policy, default calendars, page looks), because release data or its rendering depends on them. Which avatar a life gets is drawn by the current code at read time, from the type and honorific key the release already holds; no release records or reads it. If the owner reads "behaviour" more widely, the bump is the one line in `version.ts` and its test. **Superseded by [M82](m82-choose-avatar.md):** the author's avatar choice is stored release data, so M82 bumps the version.
- **The data a life carries.** `namesOf` (`src/server/public/views.ts`), the one place a life's names are built, also returns `entityType` and `honorificKey` (the key only when it is a known one, else `null`), so every read that spreads it (home and All lives, a person's page and "shared the most", the reading page, Compare, the weave) carries them with no new query. `HomeLife`, the card, the picker row and the Compare choice gained the two fields. `participantEntityOf` reuses them. The "Continue reading" index is built from the name, Arabic name and honorific forms only, so the page does not carry the two fields for every life of the release.
- **Search results** gain `honorificKey` (`string | null`, `null` for events, places, paths and passages), beside the `entityType` they already had. The result's avatar is drawn for the lives group only; the other groups keep their signs (•, ◇, ≡, “).
- **The author's preview needs no change.** It plans the workspace into the same `EntityRecord`s (`honorific_key` and `entity_type` included), so the same reads carry the fields.
- **Left as they are:** the event page's cast rows (`event-cast.tsx`), which draw an outlined first letter with a lock state for the imagery policy through `glyphOf` in `person-name.tsx`, and not `LifeGlyph`. They are the reason `initialOf` stays. Also the author's own lists and editors, which never showed the glyph.
- **`--silver` is not in the design README's table.** The tokens test checks that table against `globals.css`, so a new row there would need the design boards to change. The token sits after `--night-plate` in all three blocks, with a comment, and the tokens test checks its values and that it reads on the night plate (at least 4.5:1) in each.
- **Person page data keeps `type` and gains `entityType`.** The person read already had `type`; the two are the same value, because `namesOf` is spread into it like everywhere else. The hero reads `type`.
- **Avatar CSS.** The plate colour is a `--plate` variable set by the `night` or `toneN` class, and each shape group sets `--shape` (`gilt`, `silver`, `ground`), so a shape's `line` and `dot` classes are written once. Stroke widths are attributes, as they are part of the geometry in the table above.
