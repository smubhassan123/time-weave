# M36 — Read one life (W2, M2, M3)

[← M35](m35-home-continue-reading.md) · [All milestones](README.md) · [M37 →](m37-event-perspectives.md)

| Module | Plan phase | Depends on |
|---|---|---|
| public UI | 4 | M35 |

**Summary:** Reading a life event by event as articles, with contents and rich text (W2, M2, M3).

Builds the web (W) and mobile (M) boards named in the title from [`docs/design`](../design/README.md). Superseded v1 boards are not built.

**Scope:** a life read event by event as articles: Arabic and English title, dates in AH and CE, age range, place, "How do we know when?", the person's part first, then the shared story, sources, and "others in this moment". Rich text rendered for readers per §10.10: real heading levels, a CSS drop cap, mentions linking to person pages in the reader's script and honorific form, event links keeping the perspective, quotations with the Arabic original, figures with captions and lazy `srcset`, videos that load nothing until played and play only the cited span, and citation markers. Contents rail (web) and contents screen (mobile) grouped into chapters with read marks, in time order or the author's telling. ‹ › buttons and arrow keys (swipe only as a shortcut), and "x of N" position.

**Unit tests:** next/previous order for both orderings; read marks update; an event link keeps the perspective only when that entity took part; age text uses the chosen year type; keyboard navigation.

**Acceptance criteria**
- [ ] Flow 1 from the designs works on web and mobile.
