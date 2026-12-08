import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/shared/types';

/**
 * The Supabase client every repository takes. Repositories never create a client: the
 * factories (session-bound for the author, service-role for public reads, ADR 0004) live
 * elsewhere and pass the right one in.
 */
export type Db = SupabaseClient<Database>;

type Tables = Database['public']['Tables'];

export type TableName = keyof Tables;
export type TableRow<T extends TableName> = Tables[T]['Row'];
export type TableInsert<T extends TableName> = Tables[T]['Insert'];
export type TableUpdate<T extends TableName> = Tables[T]['Update'];

type Split<List extends string> = List extends `${infer Head},${infer Tail}`
  ? Head | Split<Tail>
  : List;

/**
 * The row of table `T` read with the select list `Columns` (`'id,revision'`, no spaces): the
 * columns it names, so the type and the query come from the one string.
 */
export type SelectedRow<T extends TableName, Columns extends string> = Pick<
  TableRow<T>,
  Split<Columns> & keyof TableRow<T>
>;
