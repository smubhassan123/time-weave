# M49 — Browser user-flow test catalogue

[← M48](m48-launch-readiness.md) · [All milestones](README.md) · [M50 →](m50-sources-editor.md)

| Module | Plan phase | Depends on |
|---|---|---|
| testing | — | all |

**Summary:** 67 browser user flows grouped by the nine design flows, for manual testing or later Playwright.

**Goal:** the flows that must work in a real browser once MVP 1 is built, for a manual pass now and a Playwright suite later. Adds no browser-testing dependency. Grouped by the nine flows on the `Flows` and `Flows-More` design boards; run each on web and on a phone-sized screen.

**Deliverable:** this catalogue with expected results, plus a recorded manual run (date, build, pass/fail per flow).

## Flow 1 · Read one life (W1, W2, M1–M3)
1. Visit without signing in; nothing asks you to sign in.
2. On Home, pick a person; the Prophet ﷺ is offered first.
3. The first event opens like an article with story, images, and sources.
4. Next and Previous buttons and arrow keys turn the page; swiping does the same on mobile.
5. Contents shows chapters, read marks, and lets you jump anywhere; switch between time order and the author's telling.
6. Close the browser, come back later; "Continue reading" on Home opens the same event.

## Flow 2 · Bring in another life (W2, W3, M2, M4, M5)
7. An event names who else shared the moment.
8. Weave one of them in with one tap, or from "shared the most".
9. The weave opens scrolled to the event you were reading.
10. Click any name to go back to reading that life alone.

## Flow 3 · Explore the weave (W3, W4, W4b, M5, M5b, M6)
11. Wheel, trackpad, keys, scrollbar, and thumb all move time; time runs top to bottom.
12. Dots crossing the red reading line light up.
13. Hover or keyboard focus shows a preview on web; the docked card shows it on mobile.
14. Open an event: the right pane on web, a full sheet on mobile.
15. Earlier and Later step one event at a time.
16. Zoom into a crowded stretch; roles appear on labels and Hijri month ticks appear.
17. "Spread them out" and the shared-only filter work and can be undone.
18. Shared events draw threads together with a gilt stitch.

## Flow 4 · Life at a moment (W3, M5, M6)
19. Stop anywhere; the reading line always marks a moment.
20. The panel says who was alive, their age ranges, offices, and era, in words.
21. A combatant at Uḥud whose birth window overlaps the battle still reads as alive.
22. With nothing on the line, the nearest events above and below are one click away.
23. Jump to "5 AH", to a CE or BCE year, and to "Badr".
24. Switch ages between lunar and solar.

## Flow 5 · Add an event, author only (W6t, M8t, W13)
25. The author signs in with a password, reloads (still signed in), and signs out. There is no sign-up page.
26. Start a new event from the button, and from a thread on the weave.
27. Typing a title that matches an existing event shows it first; choosing it keeps the shared event as one.
28. Enter a Hijri month and year; the "Means: …" line shows the CE window with the two-day allowance.
29. Enter "3 AH"; labels read "3 AH (624–625 CE)".
30. Add a duration range and an order rule ("after Uḥud"); each shows a "Means: …" line.
31. Add "died at 63 lunar years"; the window widens conservatively and the explanation names the rule.
32. Enter an unsupported or regnal date; it saves as "date being worked out" with the original text.
33. Add participants with roles; implied rules appear in the live check. Turn them off for one participation.
34. Save a contradictory rule; the save succeeds, the live check names the rules that can't all be true.
35. Save as draft, then mark ready.

## Flow 6 · Read an event from someone's side (W4, W8, W2b, M2b, M10)
36. Open ʿAlī's dot on Badr; his part, headline, and account come first, then the shared story.
37. Switch "Read as" to another participant and to Everyone; the date never changes.
38. The rest of the cast loads a page at a time; filter by part played and search names.
39. The opening duels are listed within Badr and open as their own event.
40. "Before or after?" says "after", "before", or "order not known", with the reason.
41. In a story, mentions open person pages in your chosen script and honorific form; quotations show the Arabic original; a video plays only its cited span and loads nothing before you press play.

## Flow 7 · Get oriented (W7, M9, W9, M11)
42. A person's page shows name parts in every form, summary, and where to begin.
43. Life at a glance shows birth and death windows, chapters, and offices held; ongoing groups read "continues".
44. Undated events appear as branches of known order, never as dates.

## Flow 8 · Find, adjust, share (W10–W12, M12–M14)
45. The list view shows the same weave as a readable table and works by keyboard.
46. Search "al-Ṣiddīq", "Abū Bakr", "Abu Bakr", and "أبو بكر"; each finds the same person, with results grouped by kind.
47. Search "siddiq" and open a story that names him only in Arabic script; the match is highlighted and Esc clears it.
48. Change calendars, age type, honorific form, and Arabic script; every screen updates and the choice persists.
49. Share a view; the link restores lives, zoom, reading line, open event, and perspective.
50. Share with "keep this exact edition"; after a new release the link still shows that edition, and a retired edition falls back with a notice.
51. Open a link to a merged or archived event; you get a notice or a redirect, never a dead end.

## Flow 9 · Author: people, parts, paths, releases (W13–W15, W6t)
52. Edit a person's name parts, honorific, image rules, and birth and death rules; duplicates are flagged.
53. Write each participant's headline and account in the rich-text editor; "preview as" shows it as that person.
54. In a story, use `##`, `>`, and lists; type `@siddiq` and pick Abu Bakr; type `#` and link Badr; type ﷺ after a mention of the Prophet ﷺ and it isn't doubled.
55. Paste formatted text with outside links, a table, and an image into a participant's account; only allowed formatting remains and the image is refused.
56. Add an image without a caption; saving works, the workspace lists it, and publishing waits for a caption and classification.
57. Close the tab mid-edit and reopen; the working copy is still there.
58. Split a part into a sub-event; it gets its own timing inside the parent.
59. Build a reading path, order its steps, write notes, and choose whose eyes for the path and for a step.
60. The workspace lists clashes, ready rules pointing at drafts, and pending dates, each linked to its fix.
61. Import a CSV; rows arrive as drafts, bad rows are listed, and re-importing doesn't duplicate.
62. Publish with notes; publishing is blocked while clashes remain, then succeeds after fixing them.
63. Publish twice quickly or from two tabs; exactly one release is created.
64. A reader with the site open keeps seeing the earlier release until they reload.
65. Attach calligraphy to a story about a prophet; it publishes. A figurative image blocks publishing.

## Presentation
66. Every timing state on the `Main` board is distinguishable without color.
67. Use large text, light and dark appearance, and right-to-left names on web and mobile.

**Acceptance criteria**
- [ ] Every flow has written expected results before testing starts.
- [ ] A full manual pass is recorded against a production-like deployment.
- [ ] A later Playwright suite maps one-to-one to these flow numbers.
