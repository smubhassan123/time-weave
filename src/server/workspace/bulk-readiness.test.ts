import { describe, expect, it } from 'vitest';

import type { Operation } from '@/shared/model';

import { saveEdit } from './save';
import { id } from './testing/builders';
import { createMemoryWorkspace } from './testing/memory-workspace';
import { undoEdit } from './undo';

/** 100 entities (each with a lifespan event), 60 events, and 40 passages: all drafts, 200 items. */
const ENTITIES = 100;
const EVENTS = 60;
const PASSAGES = 40;

const entityId = (n: number) => id(1000 + n);
const lifespanId = (n: number) => id(2000 + n);
const eventId = (n: number) => id(3000 + n);
const passageId = (n: number) => id(4000 + n);
const range = (count: number) => Array.from({ length: count }, (_, n) => n);

/**
 * A workspace holding those drafts, whose repositories count how often a record is read by itself
 * (`get`) and how often in bulk (`getMany`).
 */
function setup() {
  const ws = createMemoryWorkspace();
  for (const n of range(ENTITIES)) {
    ws.seed('entities', {
      id: entityId(n),
      entity_type: 'person',
      lifespan_event_id: lifespanId(n),
    });
    ws.seed('events', { id: lifespanId(n), owner_entity_id: entityId(n) });
  }
  for (const n of range(EVENTS)) {
    ws.seed('events', { id: eventId(n) });
  }
  for (const n of range(PASSAGES)) {
    ws.seed('passages', { id: passageId(n) });
  }
  const reads = { get: 0, getMany: 0 };
  const counted = <R extends { get: (id: string) => Promise<unknown>; getMany: unknown }>(
    repo: R,
  ): R => ({
    ...repo,
    get: (key: string) => {
      reads.get += 1;
      return repo.get(key);
    },
    getMany: (ids: readonly string[]) => {
      reads.getMany += 1;
      return (repo.getMany as (ids: readonly string[]) => Promise<unknown>)(ids);
    },
  });
  const { repos } = ws.deps;
  const deps = {
    ...ws.deps,
    repos: {
      ...repos,
      entities: counted(repos.entities),
      events: counted(repos.events),
      passages: counted(repos.passages),
    },
  };
  return { ws, deps, reads };
}

const markAllReady = (): Operation[] => [
  ...range(ENTITIES).map((n): Operation => ({
    op: 'set_readiness',
    type: 'entity',
    id: entityId(n),
    readiness: 'ready',
  })),
  ...range(EVENTS).map((n): Operation => ({
    op: 'set_readiness',
    type: 'event',
    id: eventId(n),
    readiness: 'ready',
  })),
  ...range(PASSAGES).map((n): Operation => ({
    op: 'set_readiness',
    type: 'passage',
    id: passageId(n),
    readiness: 'ready',
  })),
];

const readinessOf = (ws: ReturnType<typeof setup>['ws']) =>
  new Set(
    [...ws.rows('entities'), ...ws.rows('events'), ...ws.rows('passages')].map(
      (row) => row.readiness,
    ),
  );

describe('a readiness edit of many items', () => {
  it('reads the items and their lifespan events in bulk, never one by one', async () => {
    const { ws, deps, reads } = setup();
    const saved = await saveEdit(deps, { summary: 'Mark all ready', operations: markAllReady() });

    // Each entity's lifespan event follows it, so 100 + 100 + 60 + 40 flags change.
    expect(saved.readinessChanges).toHaveLength(ENTITIES * 2 + EVENTS + PASSAGES);
    expect(readinessOf(ws)).toEqual(new Set(['ready']));
    expect(ws.applied).toHaveLength(1);
    expect(reads.get).toBe(0);
    // Entities, events, passages, then the lifespan events the entities point at.
    expect(reads.getMany).toBeLessThanOrEqual(4);
  });

  it('is undone the same way, as one edit read in bulk', async () => {
    const { ws, deps, reads } = setup();
    const saved = await saveEdit(deps, { summary: 'Mark all ready', operations: markAllReady() });
    reads.get = 0;
    reads.getMany = 0;

    await undoEdit(deps, { editId: saved.editId });

    expect(readinessOf(ws)).toEqual(new Set(['draft']));
    expect(reads.get).toBe(0);
    expect(reads.getMany).toBeLessThanOrEqual(4);
  });

  it('still refuses an item that does not exist, and a lifespan event set by itself', async () => {
    const { deps } = setup();
    const missing = saveEdit(deps, {
      summary: 'Mark ready',
      operations: [{ op: 'set_readiness', type: 'event', id: id(9999), readiness: 'ready' }],
    });
    await expect(missing).rejects.toMatchObject({ kind: 'not_found' });
    const lifespan = saveEdit(deps, {
      summary: 'Mark ready',
      operations: [{ op: 'set_readiness', type: 'event', id: lifespanId(0), readiness: 'ready' }],
    });
    await expect(lifespan).rejects.toMatchObject({ kind: 'refused' });
  });
});
