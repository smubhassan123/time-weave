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

/** Readiness of an identity row (`ready` items may enter a release; `draft` items may not). */
export type Readiness = 'ready' | 'draft';
