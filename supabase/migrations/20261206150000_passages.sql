-- M52: passages, Quran verses and hadith linked to the events they were revealed or said in.
--
-- Follows ADR 0002 (schema) and ADR 0004 (access model). A passage is not an entity: it has no
-- lifespan, names, roles, or lane, and it takes its time from the events it links to. Changes:
--   1. `quran_surahs` (114 rows) and `hadith_collections` (8 rows): reference data. Names and
--      counts only; no verse text, no translation.
--   2. `passages` and `passage_versions`: identity and append-only versions, with the reference,
--      the Arabic text, the author's own translation, and the note as a rich-text field.
--   3. `passage_links`: the events a revision is tied to, copied forward per revision.
--   4. The first-revision check, the append-only and immutability triggers, and the row-level
--      security of the new tables.
--   5. `tw_apply_workspace_edit` may write them.
-- The surah list is repeated in src/shared/model/quran-surahs.ts and the starter collections in
-- src/shared/model/hadith-collections.ts; tests hold each to this file.

-- 1. Reference data --------------------------------------------------------------------------

create table public.quran_surahs (
  number     smallint primary key check (number between 1 and 114),
  name_ar    text     not null check (btrim(name_ar) <> ''),
  name_en    text     not null check (btrim(name_en) <> ''),   -- transliterated, such as "Al-Baqarah"
  ayah_count smallint not null check (ayah_count >= 1),
  revelation text     not null check (revelation in ('meccan','medinan'))
);

-- Tanzil's quran-data metadata (Hafs): 6,236 ayahs, 86 Meccan surahs and 28 Medinan.
insert into public.quran_surahs (number, name_ar, name_en, ayah_count, revelation) values
  (1, 'الفاتحة', 'Al-Fatihah', 7, 'meccan'),
  (2, 'البقرة', 'Al-Baqarah', 286, 'medinan'),
  (3, 'آل عمران', 'Ali ''Imran', 200, 'medinan'),
  (4, 'النساء', 'An-Nisa', 176, 'medinan'),
  (5, 'المائدة', 'Al-Ma''idah', 120, 'medinan'),
  (6, 'الأنعام', 'Al-An''am', 165, 'meccan'),
  (7, 'الأعراف', 'Al-A''raf', 206, 'meccan'),
  (8, 'الأنفال', 'Al-Anfal', 75, 'medinan'),
  (9, 'التوبة', 'At-Tawbah', 129, 'medinan'),
  (10, 'يونس', 'Yunus', 109, 'meccan'),
  (11, 'هود', 'Hud', 123, 'meccan'),
  (12, 'يوسف', 'Yusuf', 111, 'meccan'),
  (13, 'الرعد', 'Ar-Ra''d', 43, 'medinan'),
  (14, 'إبراهيم', 'Ibrahim', 52, 'meccan'),
  (15, 'الحجر', 'Al-Hijr', 99, 'meccan'),
  (16, 'النحل', 'An-Nahl', 128, 'meccan'),
  (17, 'الإسراء', 'Al-Isra', 111, 'meccan'),
  (18, 'الكهف', 'Al-Kahf', 110, 'meccan'),
  (19, 'مريم', 'Maryam', 98, 'meccan'),
  (20, 'طه', 'Ta-Ha', 135, 'meccan'),
  (21, 'الأنبياء', 'Al-Anbiya', 112, 'meccan'),
  (22, 'الحج', 'Al-Hajj', 78, 'medinan'),
  (23, 'المؤمنون', 'Al-Mu''minun', 118, 'meccan'),
  (24, 'النور', 'An-Nur', 64, 'medinan'),
  (25, 'الفرقان', 'Al-Furqan', 77, 'meccan'),
  (26, 'الشعراء', 'Ash-Shu''ara', 227, 'meccan'),
  (27, 'النمل', 'An-Naml', 93, 'meccan'),
  (28, 'القصص', 'Al-Qasas', 88, 'meccan'),
  (29, 'العنكبوت', 'Al-''Ankabut', 69, 'meccan'),
  (30, 'الروم', 'Ar-Rum', 60, 'meccan'),
  (31, 'لقمان', 'Luqman', 34, 'meccan'),
  (32, 'السجدة', 'As-Sajdah', 30, 'meccan'),
  (33, 'الأحزاب', 'Al-Ahzab', 73, 'medinan'),
  (34, 'سبأ', 'Saba', 54, 'meccan'),
  (35, 'فاطر', 'Fatir', 45, 'meccan'),
  (36, 'يس', 'Ya-Sin', 83, 'meccan'),
  (37, 'الصافات', 'As-Saffat', 182, 'meccan'),
  (38, 'ص', 'Sad', 88, 'meccan'),
  (39, 'الزمر', 'Az-Zumar', 75, 'meccan'),
  (40, 'غافر', 'Ghafir', 85, 'meccan'),
  (41, 'فصلت', 'Fussilat', 54, 'meccan'),
  (42, 'الشورى', 'Ash-Shura', 53, 'meccan'),
  (43, 'الزخرف', 'Az-Zukhruf', 89, 'meccan'),
  (44, 'الدخان', 'Ad-Dukhan', 59, 'meccan'),
  (45, 'الجاثية', 'Al-Jathiyah', 37, 'meccan'),
  (46, 'الأحقاف', 'Al-Ahqaf', 35, 'meccan'),
  (47, 'محمد', 'Muhammad', 38, 'medinan'),
  (48, 'الفتح', 'Al-Fath', 29, 'medinan'),
  (49, 'الحجرات', 'Al-Hujurat', 18, 'medinan'),
  (50, 'ق', 'Qaf', 45, 'meccan'),
  (51, 'الذاريات', 'Adh-Dhariyat', 60, 'meccan'),
  (52, 'الطور', 'At-Tur', 49, 'meccan'),
  (53, 'النجم', 'An-Najm', 62, 'meccan'),
  (54, 'القمر', 'Al-Qamar', 55, 'meccan'),
  (55, 'الرحمن', 'Ar-Rahman', 78, 'medinan'),
  (56, 'الواقعة', 'Al-Waqi''ah', 96, 'meccan'),
  (57, 'الحديد', 'Al-Hadid', 29, 'medinan'),
  (58, 'المجادلة', 'Al-Mujadilah', 22, 'medinan'),
  (59, 'الحشر', 'Al-Hashr', 24, 'medinan'),
  (60, 'الممتحنة', 'Al-Mumtahanah', 13, 'medinan'),
  (61, 'الصف', 'As-Saff', 14, 'medinan'),
  (62, 'الجمعة', 'Al-Jumu''ah', 11, 'medinan'),
  (63, 'المنافقون', 'Al-Munafiqun', 11, 'medinan'),
  (64, 'التغابن', 'At-Taghabun', 18, 'medinan'),
  (65, 'الطلاق', 'At-Talaq', 12, 'medinan'),
  (66, 'التحريم', 'At-Tahrim', 12, 'medinan'),
  (67, 'الملك', 'Al-Mulk', 30, 'meccan'),
  (68, 'القلم', 'Al-Qalam', 52, 'meccan'),
  (69, 'الحاقة', 'Al-Haqqah', 52, 'meccan'),
  (70, 'المعارج', 'Al-Ma''arij', 44, 'meccan'),
  (71, 'نوح', 'Nuh', 28, 'meccan'),
  (72, 'الجن', 'Al-Jinn', 28, 'meccan'),
  (73, 'المزمل', 'Al-Muzzammil', 20, 'meccan'),
  (74, 'المدثر', 'Al-Muddaththir', 56, 'meccan'),
  (75, 'القيامة', 'Al-Qiyamah', 40, 'meccan'),
  (76, 'الإنسان', 'Al-Insan', 31, 'medinan'),
  (77, 'المرسلات', 'Al-Mursalat', 50, 'meccan'),
  (78, 'النبأ', 'An-Naba', 40, 'meccan'),
  (79, 'النازعات', 'An-Nazi''at', 46, 'meccan'),
  (80, 'عبس', '''Abasa', 42, 'meccan'),
  (81, 'التكوير', 'At-Takwir', 29, 'meccan'),
  (82, 'الانفطار', 'Al-Infitar', 19, 'meccan'),
  (83, 'المطففين', 'Al-Mutaffifin', 36, 'meccan'),
  (84, 'الانشقاق', 'Al-Inshiqaq', 25, 'meccan'),
  (85, 'البروج', 'Al-Buruj', 22, 'meccan'),
  (86, 'الطارق', 'At-Tariq', 17, 'meccan'),
  (87, 'الأعلى', 'Al-A''la', 19, 'meccan'),
  (88, 'الغاشية', 'Al-Ghashiyah', 26, 'meccan'),
  (89, 'الفجر', 'Al-Fajr', 30, 'meccan'),
  (90, 'البلد', 'Al-Balad', 20, 'meccan'),
  (91, 'الشمس', 'Ash-Shams', 15, 'meccan'),
  (92, 'الليل', 'Al-Layl', 21, 'meccan'),
  (93, 'الضحى', 'Ad-Duha', 11, 'meccan'),
  (94, 'الشرح', 'Ash-Sharh', 8, 'meccan'),
  (95, 'التين', 'At-Tin', 8, 'meccan'),
  (96, 'العلق', 'Al-''Alaq', 19, 'meccan'),
  (97, 'القدر', 'Al-Qadr', 5, 'meccan'),
  (98, 'البينة', 'Al-Bayyinah', 8, 'medinan'),
  (99, 'الزلزلة', 'Az-Zalzalah', 8, 'medinan'),
  (100, 'العاديات', 'Al-''Adiyat', 11, 'meccan'),
  (101, 'القارعة', 'Al-Qari''ah', 11, 'meccan'),
  (102, 'التكاثر', 'At-Takathur', 8, 'meccan'),
  (103, 'العصر', 'Al-''Asr', 3, 'meccan'),
  (104, 'الهمزة', 'Al-Humazah', 9, 'meccan'),
  (105, 'الفيل', 'Al-Fil', 5, 'meccan'),
  (106, 'قريش', 'Quraysh', 4, 'meccan'),
  (107, 'الماعون', 'Al-Ma''un', 7, 'meccan'),
  (108, 'الكوثر', 'Al-Kawthar', 3, 'meccan'),
  (109, 'الكافرون', 'Al-Kafirun', 6, 'meccan'),
  (110, 'النصر', 'An-Nasr', 3, 'medinan'),
  (111, 'المسد', 'Al-Masad', 5, 'meccan'),
  (112, 'الإخلاص', 'Al-Ikhlas', 4, 'meccan'),
  (113, 'الفلق', 'Al-Falaq', 5, 'meccan'),
  (114, 'الناس', 'An-Nas', 6, 'meccan');

-- The author adds a collection by inserting a row and can rename it. Its key never changes,
-- because passage versions refer to it, and a collection is never deleted.
create table public.hadith_collections (
  key        text primary key check (key ~ '^[a-z]+(-[a-z]+)*$'),
  name_en    text not null check (btrim(name_en) <> ''),       -- also how a reference reads
  name_ar    text check (name_ar is null or btrim(name_ar) <> ''),
  created_at timestamptz not null default now()
);

insert into public.hadith_collections (key, name_en, name_ar) values
  ('bukhari',   'Bukhari',       'صحيح البخاري'),
  ('muslim',    'Muslim',        'صحيح مسلم'),
  ('abu-dawud', 'Abu Dawud',     'سنن أبي داود'),
  ('tirmidhi',  'Tirmidhi',      'جامع الترمذي'),
  ('nasai',     'Nasa''i',       'سنن النسائي'),
  ('ibn-majah', 'Ibn Majah',     'سنن ابن ماجه'),
  ('muwatta',   'Muwatta',       'موطأ مالك'),
  ('ahmad',     'Musnad Ahmad',  'مسند أحمد');

-- 2. Passages ----------------------------------------------------------------------------------

create table public.passages (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind        text not null check (kind in ('quran','hadith')),
  readiness   text not null default 'draft' check (readiness in ('ready','draft')),
  created_at  timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, kind)                    -- target of the version's composite foreign key
);

create table public.passage_versions (
  passage_id      uuid     not null,
  revision        integer  not null check (revision >= 1),
  kind            text     not null,
  -- The reference: a Quran passage has a surah and a run of ayahs, a hadith a collection and number.
  surah           smallint references public.quran_surahs (number),
  first_ayah      smallint check (first_ayah >= 1),
  last_ayah       smallint check (last_ayah >= 1),
  collection_key  text     references public.hadith_collections (key),
  hadith_number   integer  check (hadith_number >= 1),
  arabic          text     not null check (btrim(arabic) <> ''),
  transliteration text     check (transliteration is null or btrim(transliteration) <> ''),
  translation     text     not null check (btrim(translation) <> ''),    -- written by the author
  source_id       uuid     references public.sources (id),
  -- rt(note)
  note                jsonb,
  note_schema_version smallint,
  note_text           text,
  note_search         text,
  note_refs           jsonb,
  -- A passage no account ties to an event may be placed broadly in an era instead of linked.
  -- That it has no links as well is checked by the edit service: links are in another table.
  era_key         text     check (era_key in ('meccan-phase','medinan-phase')),
  created_at      timestamptz not null default now(),
  primary key (passage_id, revision),
  foreign key (passage_id, kind) references public.passages (id, kind),
  constraint passage_versions_reference_by_kind check (
       (kind = 'quran'
          and surah is not null and first_ayah is not null and last_ayah is not null
          and last_ayah >= first_ayah
          and collection_key is null and hadith_number is null)
    or (kind = 'hadith'
          and collection_key is not null and hadith_number is not null
          and surah is null and first_ayah is null and last_ayah is null
          and transliteration is null)
  ),
  constraint passage_versions_note_is_doc check (note is null or (jsonb_typeof(note) = 'object' and note ->> 'type' = 'doc')),
  constraint passage_versions_note_refs_object check (note_refs is null or jsonb_typeof(note_refs) = 'object'),
  constraint passage_versions_note_all_or_none check
    (num_nonnulls(note, note_schema_version, note_text, note_search, note_refs) in (0, 5))
);
create index passage_versions_source on public.passage_versions (source_id) where source_id is not null;

-- An ayah range stays inside its surah. A CHECK cannot read another table, so it is a trigger.
-- Security definer, so it sees the surah whatever the caller's row-level security.
create function public.tw_check_passage_ayah_range() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind = 'quran' and new.last_ayah > (select s.ayah_count from public.quran_surahs s where s.number = new.surah) then
    raise exception 'passage_versions: surah % has fewer than % ayahs', new.surah, new.last_ayah
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.tw_check_passage_ayah_range() from public, anon, authenticated, service_role;

create trigger passage_versions_ayah_range
  before insert on public.passage_versions
  for each row execute function public.tw_check_passage_ayah_range();

-- 3. Links ---------------------------------------------------------------------------------------
-- Copied forward with each revision, so a row never changes (append-only), as source links are.
-- The target is one table, so this one has a real foreign key.

create table public.passage_links (
  passage_id       uuid    not null,
  passage_revision integer not null check (passage_revision >= 1),
  event_id         uuid    not null references public.events (id),
  relation         text    not null check (relation in ('revealed_during','said_during','about')),
  note             text    check (note is null or (note = btrim(note) and note <> '' and char_length(note) <= 500)),
  created_at       timestamptz not null default now(),
  primary key (passage_id, passage_revision, event_id, relation),
  foreign key (passage_id, passage_revision) references public.passage_versions (passage_id, revision)
);
create index passage_links_event on public.passage_links (event_id);

-- 4. Checks, triggers, and access ---------------------------------------------------------------

create constraint trigger passages_first_revision
  after insert on public.passages deferrable initially deferred
  for each row execute function public.tw_check_first_revision('passage_versions', 'passage_id');

do $$
declare
  t text;
begin
  foreach t in array array['passage_versions', 'passage_links'] loop
    execute format(
      'create trigger %I before update or delete on public.%I
         for each row execute function public.tw_reject_modification()',
      t || '_append_only', t);
    execute format(
      'create trigger %I before truncate on public.%I
         for each statement execute function public.tw_reject_modification()',
      t || '_no_truncate', t);
  end loop;
end;
$$;

create trigger passages_immutable_columns
  before update on public.passages
  for each row execute function public.tw_reject_column_change('kind', 'created_at');

-- The surahs never change; a collection is never deleted, and its key never changes.
create trigger quran_surahs_append_only
  before update or delete on public.quran_surahs
  for each row execute function public.tw_reject_modification();
create trigger quran_surahs_no_truncate
  before truncate on public.quran_surahs
  for each statement execute function public.tw_reject_modification();
create trigger hadith_collections_no_delete
  before delete on public.hadith_collections
  for each row execute function public.tw_reject_modification();
create trigger hadith_collections_no_truncate
  before truncate on public.hadith_collections
  for each statement execute function public.tw_reject_modification();
create trigger hadith_collections_immutable_columns
  before update on public.hadith_collections
  for each row execute function public.tw_reject_column_change('key', 'created_at');

-- Anonymous gets nothing (ADR 0004): no grant, no policy. The author owns the passage tables,
-- reads the surahs, and reads, adds, and renames hadith collections.
alter table public.quran_surahs enable row level security;
revoke all on public.quran_surahs from anon;
create policy quran_surahs_select on public.quran_surahs
  for select to authenticated using (public.is_author());

alter table public.hadith_collections enable row level security;
revoke all on public.hadith_collections from anon;
create policy hadith_collections_select on public.hadith_collections
  for select to authenticated using (public.is_author());
create policy hadith_collections_insert on public.hadith_collections
  for insert to authenticated with check (public.is_author());
create policy hadith_collections_update on public.hadith_collections
  for update to authenticated using (public.is_author()) with check (public.is_author());

do $$
declare
  t text;
begin
  foreach t in array array['passages', 'passage_versions', 'passage_links'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'create policy author_all on public.%I for all to authenticated
         using (public.is_author()) with check (public.is_author())', t);
  end loop;
end;
$$;

-- 5. The write function ---------------------------------------------------------------------------
-- `tw_apply_workspace_edit` (20261204090000_featured_comparison_edits.sql) with the three new
-- tables allowed for insert and `passages` for the readiness and archive update. Nothing else changes: the
-- signature, the security mode, and the grants are kept by `create or replace`.

create or replace function public.tw_apply_workspace_edit(p_edit jsonb) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_edit_id   uuid;
  v_step      jsonb;
  v_table     text;
  v_columns   text;
  v_allowed   text[];
  v_set       text;
  v_rows      bigint;
begin
  insert into public.workspace_edits (created_at, summary, changed_records, readiness_changes, undoes_edit_id)
  values (
    (p_edit #>> '{edit,created_at}')::timestamptz,
    p_edit #>> '{edit,summary}',
    p_edit #> '{edit,changed_records}',
    p_edit #> '{edit,readiness_changes}',
    (p_edit #>> '{edit,undoes_edit_id}')::uuid
  )
  returning id into v_edit_id;

  for v_step in
    select s.step from jsonb_array_elements(p_edit -> 'steps') with ordinality as s(step, n) order by s.n
  loop
    v_table := v_step ->> 'table';

    if v_step ->> 'op' = 'insert' then
      if v_table is null or v_table <> all (array[
           'places', 'place_versions', 'sources', 'source_versions', 'source_links',
           'entities', 'entity_versions', 'events', 'event_versions', 'event_assets',
           'participations', 'participation_versions',
           'reading_paths', 'reading_path_versions', 'reading_path_items',
           'featured_comparisons', 'featured_comparison_versions',
           'passages', 'passage_versions', 'passage_links',
           'timing_rules', 'timing_rule_versions']) then
        raise exception 'tw_apply_workspace_edit: insert into % is not allowed', v_table
          using errcode = '22023';
      end if;
      -- The columns named in the row are the ones written; the rest take their defaults.
      select string_agg(quote_ident(k), ', ') into v_columns from jsonb_object_keys(v_step -> 'row') as k;
      execute format(
        'insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)',
        v_table, v_columns, v_columns, v_table)
        using v_step -> 'row';

    elsif v_step ->> 'op' = 'update' then
      v_allowed := case v_table
        when 'entities'       then array['readiness', 'archived_at', 'redirect_to_entity_id']
        when 'events'         then array['readiness', 'archived_at', 'redirect_to_event_id']
        when 'reading_paths'  then array['readiness', 'archived_at']
        when 'featured_comparisons' then array['readiness', 'archived_at']
        when 'participations' then array['archived_at']
        when 'timing_rules'   then array['archived_at']
        when 'sources'        then array['archived_at']
        when 'places'         then array['archived_at']
        when 'passages'       then array['readiness', 'archived_at']
        else null
      end;
      if v_allowed is null then
        raise exception 'tw_apply_workspace_edit: update of % is not allowed', v_table
          using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_object_keys(v_step -> 'set') as k where k <> all (v_allowed)) then
        raise exception 'tw_apply_workspace_edit: % may only change %', v_table, v_allowed
          using errcode = '22023';
      end if;
      select string_agg(format('%I = (select r.%I from jsonb_populate_record(null::public.%I, $1) as r)', k, k, v_table), ', ')
        into v_set from jsonb_object_keys(v_step -> 'set') as k;
      execute format('update public.%I set %s where id = $2', v_table, v_set)
        using v_step -> 'set', (v_step ->> 'id')::uuid;
      get diagnostics v_rows = row_count;
      if v_rows <> 1 then
        raise exception 'tw_apply_workspace_edit: % % not found', v_table, v_step ->> 'id'
          using errcode = 'P0002';
      end if;

    elsif v_step ->> 'op' = 'delete_working_copies' then
      delete from public.rich_text_working_copies
       where target_type = v_step ->> 'target_type'
         and target_id = (v_step ->> 'target_id')::uuid;

    else
      raise exception 'tw_apply_workspace_edit: unknown step %', v_step ->> 'op'
        using errcode = '22023';
    end if;
  end loop;

  return v_edit_id;
end;
$$;
