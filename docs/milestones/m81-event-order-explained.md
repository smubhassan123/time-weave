# M81 — Event editor: how an event's order was worked out

[← M80](m80-reader-v2-phone-share.md) · [All milestones](README.md) · [M82 →](m82-choose-avatar.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author UI, server | 4 | M25, M19, M29 |

**Summary:** "Before or after?" leaves the reader (v2 does not show it) and moves to the author: the event editor shows how the engine placed the event among the events near it, and why. From Mubashir's ask on 2026-12-09.

**Scope**
- A section in the event editor (`/author/events/{id}`), "How its order was worked out": for the events it is known to come before and after, and the ones whose order is unknown, list each with the rule or chain of rules that decides it, using the explanations API (M19) on the workspace's live check. Unknown order stays unknown and says so (plan §1.5).
- Each related event links to its editor; each rule links to where it is edited.
- Works with drafts as the live check does (M29); never solves in a public route.

**Out of scope:** removing "Before or after?" from v1 (it goes when v2 replaces v1), the reader's "How we know when".

**Unit tests:** the section lists before / after / unknown from a fixture with each kind; each line names its deciding rule; an event with no related events says so.

**Acceptance criteria**
- [ ] An author can see, in the editor, why an event comes before or after another, and which pairs are unordered.
