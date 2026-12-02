import 'server-only';

import type { Db, TableInsert, TableRow, TableUpdate } from './db';
import { maybeRow, row, listAll } from './outcome';

export type RoleRow = TableRow<'roles'>;

/** A custom role. `is_builtin` is always written as false: starter roles come from a migration. */
export type NewCustomRole = Pick<TableInsert<'roles'>, 'key' | 'label' | 'timing_property'> &
  Pick<TableInsert<'roles'>, 'label_ar'>;

/** The only columns that may change. A trigger refuses a change to `key` or `timing_property`. */
export type RolePatch = Pick<TableUpdate<'roles'>, 'label' | 'label_ar' | 'archived_at'>;

const TABLE = 'roles';
const at = (operation: string) => ({ table: TABLE, operation });

/** Roles are archived, never deleted, so there is no delete method. */
export function createRoleRepo(db: Db) {
  return {
    async list(options: { includeArchived?: boolean } = {}): Promise<RoleRow[]> {
      const withArchived = options.includeArchived === true;
      return listAll(() => {
        const query = db.from(TABLE).select();
        return (withArchived ? query : query.is('archived_at', null)).order('key');
      }, at('list'));
    },

    async get(key: string): Promise<RoleRow | null> {
      return maybeRow(await db.from(TABLE).select().eq('key', key).maybeSingle(), at('get'));
    },

    async insertCustom(input: NewCustomRole): Promise<RoleRow> {
      return row(
        await db
          .from(TABLE)
          .insert({ ...input, is_builtin: false })
          .select()
          .single(),
        at('insertCustom'),
      );
    },

    async update(key: string, patch: RolePatch): Promise<RoleRow> {
      return row(
        await db.from(TABLE).update(patch).eq('key', key).select().maybeSingle(),
        at('update'),
      );
    },
  };
}

export type RoleRepo = ReturnType<typeof createRoleRepo>;
