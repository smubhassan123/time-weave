import 'server-only';

type Row = Record<string, unknown>;

/**
 * Each version table, with the identity table it belongs to and the column that holds the
 * identity's id (the shape of `tw_advance_current_revision`'s trigger arguments).
 */
export const VERSION_OWNER = {
  entity_versions: { identity: 'entities', key: 'entity_id' },
  event_versions: { identity: 'events', key: 'event_id' },
  participation_versions: { identity: 'participations', key: 'participation_id' },
  timing_rule_versions: { identity: 'timing_rules', key: 'rule_id' },
  source_versions: { identity: 'sources', key: 'source_id' },
  place_versions: { identity: 'places', key: 'place_id' },
  reading_path_versions: { identity: 'reading_paths', key: 'path_id' },
  featured_comparison_versions: { identity: 'featured_comparisons', key: 'featured_comparison_id' },
  passage_versions: { identity: 'passages', key: 'passage_id' },
} as const;

/**
 * What the database does after a version row is inserted (`tw_advance_current_revision`): the
 * identity row's `current_revision` moves up to the row's revision, and never down. A memory
 * world calls it for every row it inserts into a table, so the identity rows read as they do in
 * the database. Rows of any other table, and versions whose identity is not there, change nothing.
 */
export function advanceCurrentRevision(
  rowsOf: (table: string) => Row[],
  table: string,
  version: Row,
): void {
  const owner = (VERSION_OWNER as Record<string, { identity: string; key: string } | undefined>)[
    table
  ];
  const identity =
    owner === undefined
      ? undefined
      : rowsOf(owner.identity).find((row) => row.id === version[owner.key]);
  if (identity !== undefined) {
    identity.current_revision = Math.max(
      Number(identity.current_revision ?? 0),
      Number(version.revision),
    );
  }
}
