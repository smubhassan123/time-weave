# P2 — Reader accounts (MVP 2)

[All milestones](README.md)

**Deferred until after M49.** Reader sign-up, cross-device progress, bookmarks, saved comparisons.

**Scope:** reader sign-up on the existing auth setup; the `readers` and `reader_*` tables (§12.3); `/me/…` routes with no change to public routes; import of cookie progress on first sign-in; cross-device progress, bookmarks with notes, saved comparisons; account deletion removing all reader rows (§12.4). The designs mark this as out of scope for MVP 1, so its screens are designed first.

**Unit tests:** cookie-to-account import maps every record; deletion removes every reader row; public route responses are unchanged.

**Flows to add to M49:** sign up, import local progress, continue on a second device, bookmark, save and reopen a comparison, delete the account.
