---
name: plan-milestones-from-feedback
description: Turn the person's feedback, a review or an agreed design into Siyar milestone docs in docs/milestones, then open and merge a docs-only PR. Use when asked to write, break into or plan milestones from feedback. Not for building them (that is build-feature-milestone).
---

# Turn feedback into milestone docs

The output is a docs-only PR that later threads build from with the `build-feature-milestone` skill, one milestone per thread. Each milestone file is that thread's contract, so write it for an agent who has not seen this conversation. Good examples: PR #117 (M89–M91) and #122 (M93–M94).

These are guidelines. Use judgment where the feedback doesn't fit them.

## 1. Understand each item

- Number the items as the person gave them, so docs and PRs can say "items 5, 6 and 8".
- For each item, find where it lives in the code today (file, function, CSS class) and what it does now. "Today `placeRows` labels only gaps over 6 years" is far easier to build from than "label more gaps".
- Take a quick look at the live screen only where an item's meaning depends on what's on screen (`screenshot-and-compare`); one picture is usually enough. Check real data when it matters (for example, how many people have a death date) with the Supabase connector, SELECT only.
- Search project memory for anything the person already dropped, deferred or decided on this screen.
- Some items aren't code: data the person fixes in the editor, things already handled elsewhere, ideas that need a design first. Say so rather than forcing them into a milestone.
- If the request already asks for the docs and nothing is unclear, that is the go: write them. If an item can be read more than one way, or would change what readers see in a way the person may not expect, ask once with one decision card (recommend an option) and keep writing on your recommendation. Small, reversible choices: decide and note them in the milestone.

## 2. Group items into milestones

- One milestone is one PR one thread can finish, usually one screen or one concern. Keep together items that edit the same files (they'd conflict); split items that could be built in parallel.
- Number from the highest existing M number + 1 (gaps such as M71/M72 stay unused), and check open PRs for numbers another thread already took.
- **Depends on** lists the milestones whose code this one changes (merged ones are there for context) and any new milestone it must follow. Say which new ones can run in parallel.
- Name dropped or deferred items under **Out of scope** so the builder doesn't add them back.

## 3. Write the files

Copy the shape of a recent file, such as `m90-weave-v2-rows-and-phone-columns.md`:

- Title `# MNN — <plain name>`, prev/next links, and the `Module | Plan phase | Depends on` table.
- **Summary:** whose feedback, the date, the item numbers, and the result in reader terms.
- **Scope:** per item, what happens today (with file names), what should happen, and exact numbers, copy and states where known. Where numbers need tuning, give a starting table and say how to pick them ("check a 375px phone with 2, 5, 10 lives; record the table in the PR").
- **Out of scope**, **Unit tests** (named, asserting behaviour), and **Acceptance criteria** as checkboxes a person could verify on the live site.
- Use the person's words for things on screen. Keep it short: a builder should get the milestone in a minute.

Then:

- `docs/milestones/README.md`: a `### <Theme> (<person>, <date>)` section with a short paragraph (where it came from, what was dropped, build order) and the table rows.
- Update the previous last milestone's "next" link.
- If relevant: move open entries in `docs/follow-ups.md` that this work should close to the new milestone (keep their FU numbers); for an agreed new design, add its spec and pictures under `docs/design/<name>/` and point to it from `docs/design/README.md` (as in #99, #109).

## 4. PR and merge

`gh pr` commands don't work here; use `gh api` (REST).

1. Branch, commit, push. Open the PR as a draft (`gh api repos/{owner}/{repo}/pulls -F draft=true …`) with the project attribution lines. Body like #117: "Docs only", one line per milestone with its item numbers, then dropped items and decisions with reasons.
2. Mark it ready (`…/pulls/N/ccr/ready_for_review`) and squash-merge it yourself (`-X PUT …/pulls/N/merge -f merge_method=squash`). CI skips docs-only changes, so there's nothing to wait for, and the person doesn't need to be asked.
3. Save to project memory: the milestone range, the PR, the person's decisions and what was dropped; add a pointer line to `MEMORY.md`.
4. Reply with the PR link and one line per milestone, and say which can be built in parallel. Don't start building unless the person says so. Resolve the thread.
