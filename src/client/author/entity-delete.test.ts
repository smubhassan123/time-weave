import { describe, expect, it } from 'vitest';

import { confirmsName, deleteBlockers } from './entity-delete';

describe('confirming a delete', () => {
  it('needs the name as it is, ignoring spaces at the ends', () => {
    expect(confirmsName('Abu Bakr', 'Abu Bakr')).toBe(true);
    expect(confirmsName('  Abu Bakr ', 'Abu Bakr')).toBe(true);
    expect(confirmsName('abu bakr', 'Abu Bakr')).toBe(false);
    expect(confirmsName('Abu', 'Abu Bakr')).toBe(false);
    expect(confirmsName('', 'Abu Bakr')).toBe(false);
  });

  it('cannot be confirmed for an entity with no name', () => {
    expect(confirmsName('', '')).toBe(false);
    expect(confirmsName('  ', '  ')).toBe(false);
  });
});

describe('why a delete was refused', () => {
  it('says what holds it, one line per kind, and keeps what it cannot word', () => {
    expect(
      deleteBlockers([
        { path: 'release:r3', message: 'is release 3' },
        { path: 'release:r2', message: 'is release 2' },
        { path: 'participation:p1', message: 'is an active participation' },
        { path: 'reading_path:a', message: 'has this entity as its perspective' },
        { path: 'reading_path:a', message: 'has an item with this entity as its perspective' },
        { path: 'entity:e2', message: 'redirects here' },
        { path: 'body.x', message: 'something else' },
      ]),
    ).toEqual([
      '2 kept release(s) still hold it. Archive it and publish: it can be deleted once the older releases are pruned.',
      'It still takes part in 1 event(s). Remove it from them first (see Their events).',
      '1 reading path(s) follow it, or did in an earlier revision. Change those paths first. Earlier revisions are never rewritten: if that is all that is left, archive it instead.',
      '1 archived duplicate(s) lead to it. Delete those first, or undo archiving them.',
      'something else',
    ]);
  });
});
