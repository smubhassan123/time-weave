import { describe, expect, it } from 'vitest';

import { archiveBlockers, archiveEntityEdit } from './entity-archive';

const ids = {
  entity: '00000000-0000-4000-8000-0000000000a1',
  other: '00000000-0000-4000-8000-0000000000a2',
  birth: '00000000-0000-4000-8000-0000000000b1',
  death: '00000000-0000-4000-8000-0000000000b2',
};

describe('archiving or merging an entity', () => {
  it('archives it with no redirect', () => {
    expect(archiveEntityEdit({ id: ids.entity, name: 'Ali' }, null)).toEqual({
      summary: 'Archived “Ali”',
      operations: [{ op: 'archive', type: 'entity', id: ids.entity }],
    });
  });

  it('merges it into another by archiving it as a duplicate that redirects there', () => {
    expect(
      archiveEntityEdit(
        { id: ids.entity, name: 'Ali' },
        { id: ids.other, name: 'Ali ibn Abi Talib' },
      ),
    ).toEqual({
      summary: 'Merged “Ali” into “Ali ibn Abi Talib”',
      operations: [{ op: 'archive', type: 'entity', id: ids.entity, redirectTo: ids.other }],
    });
  });

  it('removes its own lifespan rules in the same edit, so they do not block the archive', () => {
    expect(
      archiveEntityEdit({ id: ids.entity, name: 'Ali' }, null, [ids.birth, ids.death]).operations,
    ).toEqual([
      { op: 'remove_rule', ruleId: ids.birth },
      { op: 'remove_rule', ruleId: ids.death },
      { op: 'archive', type: 'entity', id: ids.entity },
    ]);
  });
});

describe('why an archive was refused', () => {
  it('says what still depends on the entity, one line per kind', () => {
    expect(
      archiveBlockers([
        { path: 'participation:p1', message: 'is an active participation' },
        { path: 'participation:p2', message: 'is an active participation' },
        { path: 'participation:p2', message: 'is an active participation' },
        { path: 'timing_rule:r1', message: 'is an active rule' },
        { path: 'operations.0', message: 'something else' },
      ]),
    ).toEqual([
      'It still takes part in 2 event(s). Remove it from them first (see Their events).',
      '1 rule(s) tie its lifespan to other events. Remove or change those rules first.',
      'something else',
    ]);
  });
});
