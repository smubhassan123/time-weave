import { describe, expect, it } from 'vitest';

import { archiveEntityEdit } from './entity-archive';

const ids = {
  entity: '00000000-0000-4000-8000-0000000000a1',
  other: '00000000-0000-4000-8000-0000000000a2',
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
});
