import { describe, expect, it } from 'vitest';

import { changedSince, describePathChange, draftCounts, draftItems } from './changes';
import type { WorkspaceItem } from './changes';

const item = (n: number, patch: Partial<WorkspaceItem> = {}): WorkspaceItem => ({
  kind: 'event',
  type: 'event',
  id: `id-${String(n)}`,
  title: `Event ${String(n)}`,
  readiness: 'ready',
  revision: 1,
  ...patch,
});

describe('the drafts', () => {
  const items = [
    item(1, { readiness: 'draft' }),
    item(2, { readiness: 'draft' }),
    item(3),
    item(4, { type: 'entity', kind: 'person', readiness: 'draft' }),
  ];

  it('picks the drafts, of one type when it is given', () => {
    expect(draftItems(items).map((row) => row.id)).toEqual(['id-1', 'id-2', 'id-4']);
    expect(draftItems(items, 'event').map((row) => row.id)).toEqual(['id-1', 'id-2']);
    expect(draftItems(items, 'passage')).toEqual([]);
  });

  it('counts the drafts of each type over all items', () => {
    expect(draftCounts(items)).toEqual({
      entity: 1,
      event: 2,
      passage: 0,
      reading_path: 0,
      featured_comparison: 0,
    });
  });

  it('counts past the rows the list shows', () => {
    const many = Array.from({ length: 150 }, (_, n) => item(n, { readiness: 'draft' }));
    expect(changedSince(many, new Map()).items).toHaveLength(100);
    expect(draftCounts(many).event).toBe(150);
  });
});

describe('what changed since the live release', () => {
  it('lists everything as new before the first release', () => {
    const { items, more } = changedSince([item(2), item(1, { readiness: 'draft' })], new Map());
    expect(items.map((row) => [row.title, row.what, row.readiness])).toEqual([
      ['Event 1', 'new', 'draft'],
      ['Event 2', 'new', 'ready'],
    ]);
    expect(more).toBe(0);
  });

  it('lists new, changed, and removed items, and leaves an unchanged ready one out', () => {
    const pinned = new Map([
      ['event:id-1', 1],
      ['event:id-2', 1],
      ['event:id-3', 1],
      ['entity:id-4', 2],
    ]);
    const { items } = changedSince(
      [
        item(1),
        item(2, { revision: 2 }),
        item(3, { readiness: 'draft' }),
        item(4, { type: 'entity', kind: 'person', revision: 2 }),
        item(5),
      ],
      pinned,
    );
    expect(items.map((row) => [row.id, row.what])).toEqual([
      ['id-2', 'changed'],
      ['id-3', 'removed'],
      ['id-5', 'new'],
    ]);
  });

  it('counts the ready items a publish would add or update, and not drafts or removed ones', () => {
    const pinned = new Map([
      ['event:id-1', 1],
      ['event:id-2', 1],
      ['event:id-3', 1],
    ]);
    const { items, ready } = changedSince(
      [
        item(1),
        item(2, { revision: 2 }),
        item(3, { readiness: 'draft' }),
        item(4),
        item(5, { readiness: 'draft' }),
      ],
      pinned,
    );
    expect(items.map((row) => [row.id, row.what])).toEqual([
      ['id-2', 'changed'],
      ['id-3', 'removed'],
      ['id-4', 'new'],
      ['id-5', 'new'],
    ]);
    expect(ready).toBe(2);
  });

  it('counts every ready item before the first release, and none when the release holds them all', () => {
    const all = [item(1), item(2), item(3, { readiness: 'draft' })];
    expect(changedSince(all, new Map()).ready).toBe(2);
    const pinned = new Map([
      ['event:id-1', 1],
      ['event:id-2', 1],
      ['event:id-3', 1],
    ]);
    expect(changedSince(all.slice(0, 2), pinned).ready).toBe(0);
  });

  it('counts past the rows it lists', () => {
    const many = Array.from({ length: 150 }, (_, n) => item(n));
    const { items, more, ready } = changedSince(many, new Map());
    expect(items).toHaveLength(100);
    expect(more).toBe(50);
    expect(ready).toBe(150);
  });

  it('keeps the first rows of a long list and counts the rest', () => {
    const many = Array.from({ length: 5 }, (_, n) => item(n));
    const { items, more } = changedSince(many, new Map(), 3);
    expect(items).toHaveLength(3);
    expect(more).toBe(2);
  });
});

describe('what changed in a reading path', () => {
  const step = (n: number, position: number, patch: Partial<Step> = {}): Step => ({
    item_id: `step-${String(n)}`,
    position,
    event_id: `event-${String(n)}`,
    endpoint: null,
    narrative: null,
    perspective_entity_id: null,
    ...patch,
  });
  type Step = Parameters<typeof describePathChange>[0][number];
  const before = [step(1, 0), step(2, 1), step(3, 2), step(4, 3)];

  it('says nothing when no step changed', () => {
    expect(describePathChange(before, before)).toBeNull();
  });

  it('counts a step moved to another place once, however far it went', () => {
    const after = [step(2, 0), step(3, 1), step(4, 2), step(1, 3)];
    expect(describePathChange(before, after)).toBe('1 step reordered');
    expect(describePathChange(before, [step(4, 0), step(3, 1), step(2, 2), step(1, 3)])).toBe(
      '3 steps reordered',
    );
  });

  it('counts steps added and removed, and does not count a step that only shifted', () => {
    const after = [step(1, 0), step(5, 1), step(2, 2), step(4, 3)];
    expect(describePathChange(before, after)).toBe('1 step added, 1 step removed');
  });

  it('counts a step whose note, event, or perspective changed as edited', () => {
    const note = { schemaVersion: 1, doc: { type: 'doc' } };
    const after = [
      step(1, 0, { narrative: note }),
      step(2, 1, { endpoint: 'end' }),
      ...before.slice(2),
    ];
    expect(describePathChange(before, after)).toBe('2 steps edited');
  });
});
