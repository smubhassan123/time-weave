# M46 — Attachments, imagery policy, and on-demand cleanup script

[← M45](m45-reader-paths.md) · [All milestones](README.md) · [M47 →](m47-density-performance.md)

| Module | Plan phase | Depends on |
|---|---|---|
| media | 5 | M27, M21 |

**Summary:** Images, drawings, video blocks, the imagery policy, and the author-run cleanup script.

**Scope**
- Media: upload to a temporary key (the browser sends the file straight to a signed URL, [ADR 0004](../adr/0004-access-model.md)), verify checksum and metadata on the server, attach through an edit; files served through release-pinned paths (§13.1). Originals are served as they are, with no thumbnail pipeline ([ADR 0002](../adr/0002-database-schema.md), "Attachments"; image widths are FU-151).
- Rich-text media (§7.9): image blocks added by Media, drag, or paste, with a placeholder until verified; required caption and classification before publishing; an in-editor imagery-policy warning and enforcement at publish (§11.7), including images inside rich text; the image toolbar (classification, column or full width, edit drawing, remove); a separate drawing tool saving an SVG asset; YouTube video blocks with start and end times (YouTube links only: a video file is not accepted); PDFs attached and listed on the event's page but not embedded (citing one as a source waits for the Sources editor, FU-154); the event media list (W6t section 5) showing where each asset appears, with "Insert at cursor".
- `npm run cleanup`: a local script only the author runs with the service-role key in their own `.env`. It is not deployed and never scheduled. It removes unattached temporary uploads past a retention period (7 days, `--older-than-days N`); verified files are never removed. Dry run by default; `--apply` deletes.

**Unit tests:** object keys ignore filenames; an unverified upload cannot be attached; a figurative image for a prophet blocks publish, whether attached or inside a body; removing an image from text keeps the asset; video blocks keep start and end times; cleanup never selects an attached or release-referenced file; a dry run deletes nothing.

**Acceptance criteria**
- [ ] The §14.1 imagery-policy row passes.
