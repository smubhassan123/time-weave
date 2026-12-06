import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const DIRECTORY = fileURLToPath(new URL('../../../supabase/migrations/', import.meta.url));
const FILES = readdirSync(DIRECTORY)
  .filter((name) => name.endsWith('.sql'))
  .sort();
const read = (name: string) => readFileSync(`${DIRECTORY}${name}`, 'utf8');
const MIGRATION = FILES.find((name) => name.endsWith('_delete_entity.sql')) ?? '';
const SQL = MIGRATION === '' ? '' : read(MIGRATION);
const DATABASE_TYPES = readFileSync(
  fileURLToPath(new URL('../../shared/types/database.ts', import.meta.url)),
  'utf8',
);

/** The tables that hold a foreign key to an entity, event, participation, or timing rule. */
function tablesReferencing(parents: readonly string[]): string[] {
  const found = new Set<string>();
  for (const name of FILES) {
    for (const match of read(name).matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
      const [, table, body] = match;
      if (
        table !== undefined &&
        parents.some((parent) => new RegExp(`references public\\.${parent} \\(`).test(body ?? ''))
      ) {
        found.add(table);
      }
    }
  }
  return [...found].sort();
}

describe('the migration that deletes an entity', () => {
  it('comes after the tables it deletes from, and defines tw_delete_entity for the author alone', () => {
    expect(MIGRATION).not.toBe('');
    expect(MIGRATION > '20261206190000').toBe(true);
    expect(SQL).toContain('create function public.tw_delete_entity(p_entity_id uuid) returns void');
    expect(SQL).toContain("language plpgsql security definer set search_path = ''");
    expect(SQL).toContain('if not public.is_author() then');
    expect(SQL).toContain(
      'revoke all on function public.tw_delete_entity(uuid) from public, anon, service_role;',
    );
    expect(SQL).toContain(
      'grant execute on function public.tw_delete_entity(uuid) to authenticated;',
    );
  });

  it('lets the append-only guard through a delete only while the function has set its setting', () => {
    expect(SQL).toContain('create or replace function public.tw_reject_modification()');
    expect(SQL).toContain(
      "if tg_op = 'DELETE' and coalesce(current_setting('tw.deleting_entity', true), '') = 'on' then",
    );
    expect(SQL).toContain("perform set_config('tw.deleting_entity', 'on', true);");
    expect(SQL).toContain("perform set_config('tw.deleting_entity', 'off', true);");
    expect(SQL.match(/set_config\('tw\.deleting_entity'/g)).toHaveLength(2);
  });

  it('refuses an entity that is not archived, or that a kept release holds', () => {
    expect(SQL).toContain('if v_archived_at is null then');
    expect(SQL).toContain('select 1 from public.release_items i');
  });

  it("deletes from every table that refers to an entity, event, participation, or rule, except other items' history", () => {
    const deletes = [...SQL.matchAll(/delete from public\.(\w+)/g)].map((match) => match[1]);
    // Other items' history: their foreign keys refuse the delete.
    const keptByForeignKey = ['reading_path_versions', 'reading_path_items', 'passage_links'];
    const cascaded = ['bound_explanations'];
    const referencing = tablesReferencing([
      'entities',
      'events',
      'participations',
      'timing_rules',
      'event_versions',
    ]).filter((table) => !cascaded.includes(table));
    expect(referencing).toEqual(
      expect.arrayContaining(['entity_versions', 'participations', 'timing_rule_versions']),
    );
    for (const table of referencing) {
      expect(
        [...deletes, ...keptByForeignKey, 'resolved_events'],
        `no delete for ${table}`,
      ).toContain(table);
    }
  });

  it('is in the generated types', () => {
    expect(DATABASE_TYPES).toContain('"tw_delete_entity"');
    expect(DATABASE_TYPES).toContain('{ Args: { "p_entity_id": string }; Returns: undefined');
  });
});
