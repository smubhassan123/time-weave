# M21 — Release builder: manifest, validation, solve, and reuse

[← M20](m20-workspace-edit-service.md) · [All milestones](README.md) · [M22 →](m22-atomic-publish.md)

| Module | Plan phase | Depends on |
|---|---|---|
| server | 2 | M19, M20, M26 |

**Summary:** Builds a release from ready items, checks references and rich text, and re-solves only what changed.

**Scope:** steps 2–6 of §7.5: manifest from ready items; draft exclusion with re-checking; reference validation; normalize, compile, and solve every group; reuse component results by input hash (excluding titles, bodies, headlines, narratives, and sources); rebuild derived rich-text copies so renamed entities are searchable; write results and explanations. Publish checks also cover rich text: mentions or links to items not in the release, and images without a caption or classification, block publishing (§7.10).

**Unit tests:** a ready rule pointing at a draft event blocks with a clear message; so does a ready body mentioning a draft entity; a narrative-only edit reuses every component result; removing a bridge rule splits a group; any contradiction or empty window stops the build.

**Acceptance criteria**
- [ ] Nothing the builder writes is visible to readers until M22 moves the pointer.
