import { describe, expect, it } from 'vitest';

import { advanceCurrentRevision } from './current-revision';

type Row = Record<string, unknown>;

function world() {
  const tables: Record<string, Row[]> = { events: [{ id: 'e1', current_revision: null }] };
  const rowsOf = (table: string): Row[] => (tables[table] ??= []);
  return { rowsOf, current: () => tables.events?.[0]?.current_revision };
}

describe('advanceCurrentRevision', () => {
  it('sets the first revision, and moves up with later ones', () => {
    const { rowsOf, current } = world();
    advanceCurrentRevision(rowsOf, 'event_versions', { event_id: 'e1', revision: 1 });
    expect(current()).toBe(1);
    advanceCurrentRevision(rowsOf, 'event_versions', { event_id: 'e1', revision: 3 });
    expect(current()).toBe(3);
  });

  it('never moves down', () => {
    const { rowsOf, current } = world();
    advanceCurrentRevision(rowsOf, 'event_versions', { event_id: 'e1', revision: 3 });
    advanceCurrentRevision(rowsOf, 'event_versions', { event_id: 'e1', revision: 2 });
    expect(current()).toBe(3);
  });

  it('ignores other tables, and versions with no identity row', () => {
    const { rowsOf, current } = world();
    advanceCurrentRevision(rowsOf, 'event_assets', { event_id: 'e1', revision: 5 });
    advanceCurrentRevision(rowsOf, 'event_versions', { event_id: 'other', revision: 5 });
    expect(current()).toBeNull();
  });
});
