# P1 — Exports

[All milestones](README.md)

**Deferred until after M49.** JSON and CSV downloads, turning on the share dialog's data download.

**Scope:** `exports` table and storage; `/r/{release}/exports/{format}` producing release-pinned JSON and CSV per §13.2; `illustrative_*` fields kept separate; the "Download the data behind this view" section of the share dialog (W12, M14) turned on; expired exports added to the cleanup script. How exports are generated is decided here.

**Unit tests:** CSV has explicit bound and inclusivity columns and empty cells for unknown dates; JSON round-trips through M8 schemas; an export stays pinned to its release.

**Flows to add to M49:** download a view as CSV and JSON and check the columns; publish while a download runs and confirm it matches its edition.
