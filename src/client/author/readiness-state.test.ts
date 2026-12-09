import { describe, expect, it } from 'vitest';

import type { WorkspaceEdit } from '@/shared/model';

import { changesContent, releaseStateOf } from './readiness-state';

describe('where an item stands against the live release', () => {
  it('says the five states of the table, for each pin and readiness', () => {
    expect(releaseStateOf(null, 'draft')).toBe('draftNew');
    expect(releaseStateOf(null, 'ready')).toBe('readyNew');
    expect(releaseStateOf({ release: 3, changed: false }, 'ready')).toBe('published');
    expect(releaseStateOf({ release: 3, changed: true }, 'ready')).toBe('publishedChanges');
    // A published item that is a draft now leaves the site, changed or not.
    expect(releaseStateOf({ release: 3, changed: false }, 'draft')).toBe('publishedDraft');
    expect(releaseStateOf({ release: 3, changed: true }, 'draft')).toBe('publishedDraft');
  });

  it('counts an edit as a change to the item unless it only sets readiness', () => {
    const readinessOnly: WorkspaceEdit = {
      summary: 'x',
      operations: [{ op: 'set_readiness', type: 'event', id: 'a', readiness: 'draft' }],
    };
    expect(changesContent(readinessOnly)).toBe(false);
    expect(
      changesContent({
        ...readinessOnly,
        operations: [
          ...readinessOnly.operations,
          { op: 'remove_rule', ruleId: '00000000-0000-4000-8000-000000000001' },
        ],
      }),
    ).toBe(true);
  });
});
