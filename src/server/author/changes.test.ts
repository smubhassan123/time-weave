import { describe, expect, it } from 'vitest';

import { changedSince } from './changes';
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

  it('keeps the first rows of a long list and counts the rest', () => {
    const many = Array.from({ length: 5 }, (_, n) => item(n));
    const { items, more } = changedSince(many, new Map(), 3);
    expect(items).toHaveLength(3);
    expect(more).toBe(2);
  });
});
