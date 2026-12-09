# M83 — Discard changes, and say what Draft does to a published item

[← M82](m82-choose-avatar.md) · [All milestones](README.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server, author UI, shared | 4 | M29, M73, M74, M75 |

**Summary:** The author can put a published person, event, passage, reading path or featured comparison back to what the live release shows (**Discard changes**), and can throw away unsaved form edits (**Discard unsaved edits**). The editor header and the workspace stop showing the bare Draft/Ready flag and say what readers will see instead. The readiness model does not change (**Option A**, chosen by Mubashir on 2026-12-09): Ready still means "put the current revision in the next publish", and Draft on a published item still takes it off the site at the next publish, but the button now says so and asks first. From Mubashir's ask on 2026-12-09; proposal and mockup: *Discard changes and clearer readiness wording* (https://claude.ai/artifact/8uTZFy3gcE6PPjk7zPME3N).

**How it works today (unchanged by this milestone):** saving writes a new revision; readiness is one flag on the identity row, not per revision; a publish pins every ready, unarchived item at its current revision in `release_items`, with its parts (participations, timing rules, a passage's links). Saving never changes readiness, so a saved edit to a ready item goes live at the next publish. A pinned item that is now a draft is listed as `removed` by "Changed since release" (M73).

## Scope

### 1. Discard changes (server)

- **A new workspace operation `revert_to_release { type, id }`** for `entity`, `event`, `passage`, `reading_path`, `featured_comparison`, saved as one workspace edit through the usual save path (`saveEdit`), with the summary "Discarded changes to “{title}”". Undo reverses it like any other edit.
- **The target is the live release's pin**, read with the same query the overview uses (`pinnedRevisions` in `src/server/author/overview.ts`; move it to one shared reader, do not copy it). There is no "last ready version": readiness is not recorded per revision. An item with no pin is refused (`invalid`, "has never been published"); an archived item is refused (Undo in the history brings it back).
- **What it writes**, reusing Undo's copy-forward code (`snapshot` and its writer in `src/server/workspace/undo.ts`; extract a shared helper, one implementation):
  - A new revision of the item copying its pinned revision with everything that belongs to that revision: citations, event attachments, reading path steps, passage links.
  - The same for the parts the item owns, pinned in the same release:
    - **Entity:** its lifespan event, and the timing rules on that lifespan (birth, death, age).
    - **Event:** its participations and its timing rules.
    - A part pinned in the release is copied back to its pinned revision when its current revision differs, and unarchived when it was removed since.
    - A part created or unarchived since the release (not pinned) is archived, the same way `remove_participation` / `remove_rule` do.
  - Readiness of the item (and of its lifespan event) is set back to `ready`, since everything pinned was ready. This is the way back from an unwanted "Take off the site".
  - Nothing is written when the item and its parts already match the pin (`invalid`, "has no changes since release N").
- **Never touches other items.** A person's participations in other people's events belong to those events; passage links belong to passages; rules on other events that mention this item stay. Discarding a person does not change any event other than its own lifespan; discarding an event does not change the passages linked to it.
- **Safety:** the copied revisions go through the same validation as a save. If the pinned revision cites a source or place that is archived now, names a role that no longer exists, or a rule points at an event that is archived now, the whole edit is refused with every reason listed (the existing `WorkspaceEditError` problems), and nothing is written. The workspace check runs after the save as usual, so a date conflict with something else edited since the release is reported before the next publish.
- **Preview of what it will do:** `GET /author/discard-preview?type=&id=` answers the release number and a short list of what will change (fields of the item that differ, parts that will be put back, parts that will be removed), worked out from the pin and the current revisions without writing anything. The confirm dialog shows it.
- **Rich-text working copies** (`rich_text_working_copies`, M27 autosave) of the item and its parts are deleted with the discard, so the editor does not bring back the discarded text on reload.

### 2. Discard unsaved edits (client)

- Each of the five editors gets **Discard unsaved edits**, shown only while the form differs from what was last saved. It resets the form to the saved baseline and drops the autosaved rich-text copy for the open fields. No server edit is written; it asks to confirm first.

### 3. Say what readers will see (author UI, strings)

The editor knows the item's pin (the editor page loads it with the item, from the same shared reader as above). The header badge and the readiness buttons follow five states:

| State | Header badge | Buttons |
|---|---|---|
| Never published, draft | Draft · not on the site | Mark ready to publish |
| Never published, ready | Ready · goes live at next publish | Back to draft |
| Published, no changes | Published | Take off the site… |
| Published, changes saved and ready | Published · changes go live at next publish | Discard changes… · Take off the site… |
| Published, now a draft | Leaves the site at next publish | Keep on the site · Discard changes… |

- **Take off the site…** opens a confirm: "“{title}” stays on the site until the next publish, then readers no longer see it. Its parts go with it. You can put it back with Keep on the site before then." It sets readiness to draft, as "Move back to draft" does today. "Move back to draft" is removed everywhere.
- **Keep on the site** sets readiness back to ready (the saved changes go live with it). **Discard changes…** opens the confirm with the preview list from section 1: Keep editing · Discard.
- A small note under the buttons says which release readers see now ("Readers see release N until the next publish") for published items.
- **Workspace (M73):** "Changed since release" rows use the same words for their badge (new rows "Ready to publish" / "Draft", changed rows "Changes go live", removed rows "Leaves the site"); each changed or removed row gets a Discard action with the same confirm. "Mark all ready (N)" becomes "Mark all ready to publish (N)", and its per-type buttons follow.
- One set of strings for the five editors: move the repeated `readiness` blocks in `src/shared/strings/en.ts` into one shared block (keep the per-editor `newNote` lines).
- The mockup in the proposal doc shows the header for the "changes saved and ready" state and the discard confirm.

## Out of scope

- Changing what Draft means for a published item (Option B, "Draft holds changes"): not chosen.
- Discarding a single part (one participation or one rule) on its own, discarding to a release older than the live one, and discarding sources or places (they have no readiness and no editor header).
- Bulk "Discard all changes".

## Unit tests

- `revert_to_release` on an entity: copies the pinned entity, lifespan event and lifespan rules; archives a rule added since; unarchives a rule removed since; sets readiness ready; leaves the person's participations in other events alone.
- On an event: copies the pinned event with its attachments and citations; puts back a changed participation; archives a participation added since; unarchives one removed since; leaves linked passages alone.
- On a passage, reading path and featured comparison: copies links, steps and lives of the pinned revision.
- Refused, with nothing written: never published, archived, no changes since release, pinned revision cites a source archived since.
- Undo of a discard puts the discarded changes back.
- The discard preview lists exactly what the save then changes.
- Working copies of the item and its parts are gone after a discard.
- Header state for each of the five rows of the table; "Take off the site…" and "Discard changes…" confirm before saving; "Discard unsaved edits" resets the form and is hidden when nothing is unsaved.
- Workspace rows show the new words and the Discard action only on changed and removed rows.

## Acceptance criteria

- [ ] After saving changes to a published person, the author can discard them and the editor shows the person as the live release does, marked "Published".
- [ ] A person moved off the site by mistake can be put back with Keep on the site or Discard changes before the next publish.
- [ ] No editor or workspace button says "Move back to draft"; taking a published item off the site always says so and asks first.
- [ ] Discarding never changes another person, event or passage.
