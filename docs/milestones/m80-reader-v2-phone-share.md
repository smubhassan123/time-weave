# M80 — Reader v2: phones and share

[← M79](m79-reader-v2-people-read-as.md) · [All milestones](README.md) · [M81 →](m81-event-order-explained.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 5 | M77, M78, M79 |

**Summary:** v2 on a phone, and v2's share without "Keep this exact edition".

**Design:** [`docs/design/reader-v2`](../design/reader-v2/README.md) ("Phones" section of the README; `Share.dc.html`). There is no phone board for v2; the README's words are the spec.

**Scope**
- **Under 900px** one column: breadcrumb, main column, then the side column's sections in order (In this life, People, Sources, How dates work). The In this life card keeps its 440px scroll limit. The Read as pill wraps under the chips when there is no room. "All N people" opens the bottom tray (the shared `Sheet` already does this under 720px).
- v2 shows the site header's phone form and, at first, the tab bar like other pages; it does not use v1's phone reading chrome (compact top bar, progress slider, ‹ Contents › bottom bar). Page turns are the card's ‹ › and Previous / Next. (M104 later replaced the tab bar on v2's reading pages with a reading bar of ‹ place ›.)
- On a 375×812 phone the event's title plate is visible without scrolling.
- Text size (Aa): v2 offers the reader's display settings from the breadcrumb row (reuse `DisplaySettingsButton`), on web and phone.
- **Share (functionality change, v2 only):** v2's share (from the breadcrumb row, reusing `ShareSection` in the `Sheet`) has no "Keep this exact edition" checkbox and no note under it: the link always follows the latest release (`pinned` false). v1's share is unchanged until v2 replaces it.

**Out of scope:** replacing v1, removing pinned links from the app.

**Unit tests:** v2's share link is never pinned and renders no checkbox; v1's share still has it; the v2 layout puts the side sections after the story under 900px (class or order check).

**Acceptance criteria**
- [ ] v2 reads well on a 375px phone: title first, nothing clipped, no sideways scroll.
- [ ] The people tray and life picker open as bottom trays on a phone.
- [ ] Sharing from v2 gives a link to the latest release.
