# M25 — Event editor: what, when, and who (W6t sections 1–3)

[← M24](m24-author-shell-person-editor.md) · [All milestones](README.md) · [M26 →](m26-rich-text-foundation.md)

| Module | Plan phase | Depends on |
|---|---|---|
| author | 3 | M24, M9–M11 |

**Summary:** Event editor: what happened, "is this already here?", dates and rules with "Means: …" lines, participants (W6t).

The author screens follow the designs marked "Build" in [`docs/design`](../design/README.md): W13, W14, W6t and M8t, and W15. W6 and M8 are reference only.

**Scope**
- **What happened:** title, Arabic title, kind (a moment or lasted a while), "show it as" (event, period, phase, tenure, residence), place.
- **"Is this already here?":** similar events shown first, with "Open that event" or "It's a different event", so shared events stay one event.
- **When:** date entry in AH or CE at day, month, or year precision, "between" windows, duration ranges, and order rules (after, before, same time, at or before, meets, inside) through the calendar module, each with a plain-language "Means: …" line. "+ Add a timing rule" covers dates, order, gaps, durations, and ages.
- **No rule is read-only.** Every rule that names an event can be changed in the event editor, and every rule on a lifespan event in the entity editor (which reuses the same drafts and card; only its friendly birth, death, and "died aged N" drafts are its own). The editor never shows a rule it cannot edit and has no "Another rule on this event" fallback. To keep that true, `bodyOfRule` is total for every rule `timingRuleSchema` accepts that names the event, and the editor only ever writes rules through `productRuleSchema` and `normalizeProductRule`, never by building a stored rule by hand. The shapes that had no product rule gained one: `strictly_before` and `same_instant` (with an endpoint on each side), optional `xEndpoint` and `yEndpoint` on `gap` (default: the end of x and the start of y), and optional `lifespanEndpoint` and `eventEndpoint` on `age_at_event` (default: both starts). A rule can compare this event's own start and end. Dates can be an exact time of day (precision "an exact time", solar calendars only, since Hijri has no exact instants) or only words ("pending" and "around" with the author's wording); as with approximate and tolerance, the form keeps what the date form does not show, so a rule saved from the form decodes back to the same rule.
- **Inside a period:** on a phase event, the rules section offers one button for each phase the event is not already inside ("Put it inside The Meccan period"), which adds the `contained_in` rule and its "Means: …" line in one click. The same builder (`insideRuleDraft`) makes the sub-event rule.
- **Who was there:** participants with roles and the implied-rules toggle.
- Entry points: "New event", and on the weave (when the author is signed in) a long-press or button on a thread near where the event belongs.

**Unit tests:** payload mapping for every rule kind; a property test that `ruleOfDraft(draftOfRule(rule))` gives back the same rule and never a read-only draft, for the event editor and the entity editor; component tests for "Inside a period" and for changing a rule that used to be read-only; "Means: …" text for every rule kind, including the Hijri two-day allowance; the "N years after" control requires a form and calendar; similar-event matching.

**Acceptance criteria**
- [ ] Every M8 rule kind can be created, replaced, and removed from the UI.
