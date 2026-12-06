import { describe, expect, it } from 'vitest';

import type { TableRow } from '@/server/repo';

import { loadEntityEvents } from './entity-events';
import type { EntityEventsRepos } from './entity-events';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AT = '2026-01-01T00:00:00Z';
const PERSON = id(1);

const event = (n: number, patch: Partial<TableRow<'events'>> = {}): TableRow<'events'> => ({
  id: id(n),
  slug: `event-${String(n)}`,
  owner_entity_id: null,
  readiness: 'ready',
  archived_at: null,
  redirect_to_event_id: null,
  created_at: AT,
  ...patch,
});

const eventVersion = (n: number, title: string): TableRow<'event_versions'> => ({
  event_id: id(n),
  revision: 1,
  title,
  title_ar: null,
  title_search: '',
  summary: null,
  body: null,
  body_schema_version: null,
  body_search: null,
  body_text: null,
  body_refs: null,
  kind: 'duration',
  display_class: 'event',
  place_id: null,
  look: 'default',
  created_at: AT,
});

const part = (
  n: number,
  eventN: number,
  patch: Partial<TableRow<'participations'>> = {},
): TableRow<'participations'> => ({
  id: id(n),
  entity_id: PERSON,
  event_id: id(eventN),
  role_key: 'commander',
  archived_at: null,
  created_at: AT,
  ...patch,
});

const partVersion = (
  n: number,
  eventN: number,
  patch: Partial<TableRow<'participation_versions'>> = {},
): TableRow<'participation_versions'> => ({
  participation_id: id(n),
  revision: 1,
  entity_id: PERSON,
  event_id: id(eventN),
  role_key: 'commander',
  role_label: null,
  headline: 'Led the army',
  narrative: { type: 'doc', content: [] },
  narrative_schema_version: 1,
  narrative_search: null,
  narrative_text: null,
  narrative_refs: null,
  editorial_order: 0,
  implied_rules_enabled: true,
  created_at: AT,
  ...patch,
});

const role = (key: string, label: string): TableRow<'roles'> => ({
  key,
  label,
  label_ar: null,
  timing_property: 'exists_during',
  is_builtin: true,
  archived_at: null,
  created_at: AT,
});

interface World {
  events: TableRow<'events'>[];
  eventVersions: TableRow<'event_versions'>[];
  parts: TableRow<'participations'>[];
  partVersions: TableRow<'participation_versions'>[];
  links?: { target_id: string; target_revision: number }[];
}

function repos(world: World): EntityEventsRepos {
  return {
    events: {
      list: (options) =>
        Promise.resolve(
          world.events.filter(
            (row) => options?.includeArchived === true || row.archived_at === null,
          ),
        ),
      getCurrentMany: (ids) =>
        Promise.resolve(world.eventVersions.filter((version) => ids.includes(version.event_id))),
    },
    participations: {
      listByEntity: (entityId, options) =>
        Promise.resolve(
          world.parts.filter(
            (row) =>
              row.entity_id === entityId &&
              (options?.includeArchived === true || row.archived_at === null),
          ),
        ),
      getCurrentMany: (ids) =>
        Promise.resolve(
          world.partVersions.filter((version) => ids.includes(version.participation_id)),
        ),
    },
    roles: {
      list: () => Promise.resolve([role('commander', 'Commander'), role('companion', 'Companion')]),
    },
    sources: {
      listLinksForTarget: (type, targetId, revision) =>
        Promise.resolve(
          (world.links ?? [])
            .filter((link) => link.target_id === targetId && link.target_revision === revision)
            .map((link) => ({
              source_id: id(900),
              target_type: type,
              target_id: link.target_id,
              target_revision: link.target_revision,
              locator: null,
              created_at: AT,
            })),
        ),
    },
  };
}

describe('loadEntityEvents', () => {
  it('lists a draft event and an archived event, by title, with the role labels', async () => {
    const rows = await loadEntityEvents(
      repos({
        events: [
          event(10, { readiness: 'draft' }),
          event(11, { archived_at: '2026-02-01T00:00:00Z' }),
          event(12),
          event(13),
        ],
        eventVersions: [
          eventVersion(10, 'Second'),
          eventVersion(11, 'Third'),
          eventVersion(12, 'First'),
          eventVersion(13, 'Not theirs'),
        ],
        parts: [part(20, 10), part(21, 11), part(22, 12, { role_key: 'companion' })],
        partVersions: [
          partVersion(20, 10),
          partVersion(21, 11),
          partVersion(22, 12, { role_key: 'companion' }),
        ],
      }),
      PERSON,
    );
    expect(rows.map((row) => [row.title, row.readiness, row.archived, row.roles])).toEqual([
      ['First', 'ready', false, ['Companion']],
      ['Second', 'draft', false, ['Commander']],
      ['Third', 'ready', true, ['Commander']],
    ]);
  });

  it('flags a part with no headline, no narrative, or no source', async () => {
    const [complete, bare] = await loadEntityEvents(
      repos({
        events: [event(10), event(11)],
        eventVersions: [eventVersion(10, 'A complete part'), eventVersion(11, 'B bare part')],
        parts: [part(20, 10), part(21, 11)],
        partVersions: [
          partVersion(20, 10),
          partVersion(21, 11, { headline: '  ', narrative: null }),
        ],
        links: [{ target_id: id(20), target_revision: 1 }],
      }),
      PERSON,
    );
    expect(complete?.missing).toEqual({ headline: false, narrative: false, source: false });
    expect(bare?.missing).toEqual({ headline: true, narrative: true, source: true });
    expect(bare?.headlines).toEqual([]);
  });

  it('reads a source of an older revision as no source', async () => {
    const [row] = await loadEntityEvents(
      repos({
        events: [event(10)],
        eventVersions: [eventVersion(10, 'Event')],
        parts: [part(20, 10)],
        partVersions: [partVersion(20, 10, { revision: 2 })],
        links: [{ target_id: id(20), target_revision: 1 }],
      }),
      PERSON,
    );
    expect(row?.missing.source).toBe(true);
  });

  it('is one row for an event with two parts, with both roles and the headlines they have', async () => {
    const rows = await loadEntityEvents(
      repos({
        events: [event(10)],
        eventVersions: [eventVersion(10, 'Event')],
        parts: [part(20, 10), part(21, 10, { role_key: 'central-figure' })],
        partVersions: [
          partVersion(20, 10, { editorial_order: 1, headline: null }),
          partVersion(21, 10, {
            editorial_order: 0,
            role_key: 'central-figure',
            role_label: 'The one it is about',
          }),
        ],
      }),
      PERSON,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      roles: ['The one it is about', 'Commander'],
      headlines: ['Led the army'],
      missing: { headline: false },
    });
  });

  it('leaves out an archived participation and another entity’s parts', async () => {
    const rows = await loadEntityEvents(
      repos({
        events: [event(10), event(11)],
        eventVersions: [eventVersion(10, 'Left'), eventVersion(11, 'Other')],
        parts: [
          part(20, 10, { archived_at: '2026-02-01T00:00:00Z' }),
          part(21, 11, { entity_id: id(2) }),
        ],
        partVersions: [partVersion(20, 10), partVersion(21, 11, { entity_id: id(2) })],
      }),
      PERSON,
    );
    expect(rows).toEqual([]);
  });
});
