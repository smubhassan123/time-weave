# M28 — Participants' parts, perspectives, and sub-events (W6t section 3)

[← M27](m27-tiptap-editor.md) · [All milestones](README.md) · [M29 →](m29-workspace-screen.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M27 |

**Summary:** Per-participant headlines and narratives, "Preview as", and "Make a sub-event".

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope:** each participant row expands to its headline, narrative (narrative tool set), and "Sources for his part"; editorial order among participants; "Preview as ʿAlī" building the perspective view from the draft; "Make a sub-event" creating an event with that participant, contained in the shared event, and moving the narrative or a selected part of it (mentions, links, and media travel unchanged). The event's own sources ("Sources for the battle", "Cited for the date") and the page look.

**Unit tests:** preview-as leads with that entity's roles, headline, and narrative; an entity with two roles shows both in order; making a sub-event creates the event, participation, and containment rule and moves the chosen text; a rule placing the sub-event outside its parent is a contradiction.

**Acceptance criteria**
- [ ] The §14.1 perspective-view, several-roles, narrative-edit, and sub-event rows pass.
