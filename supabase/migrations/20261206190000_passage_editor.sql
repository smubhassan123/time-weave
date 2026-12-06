-- M54: the passage editor. Follows ADR 0002 (schema). The editor keeps the note of a passage as
-- an autosaved working copy, as it does the story of an event, so `rich_text_working_copies`
-- may name a passage and its `note` field (FU-188). `tw_apply_workspace_edit` needs no change:
-- its `delete_working_copies` step already deletes by target type and id, which writeVersion
-- now also sends for a passage.

alter table public.rich_text_working_copies
  drop constraint rich_text_working_copies_target_type_check;
alter table public.rich_text_working_copies
  add constraint rich_text_working_copies_target_type_check
  check (target_type in ('entity','event','participation','reading_path_item','passage'));

alter table public.rich_text_working_copies
  drop constraint rich_text_working_copies_field_check;
alter table public.rich_text_working_copies
  add constraint rich_text_working_copies_field_check
  check (field in ('body', 'narrative', 'about', 'note'));
