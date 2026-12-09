import { describe, expect, it } from 'vitest';

import { editQuerySchema, editResponseSchema } from './author-edit';

const ID = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const CONSISTENT = { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] };

describe('what a save is asked and answers', () => {
  it('reads an edit with its check, and with the bounds or the order it was asked for', () => {
    const response = {
      edit: {
        editId: ID,
        changedRecords: [{ type: 'event', id: OTHER, revision: 2, change: 'revised' }],
        readinessChanges: [],
      },
      check: CONSISTENT,
    };
    expect(editResponseSchema.parse(response)).toEqual(response);
    expect(editResponseSchema.safeParse({ ...response, check: undefined }).success).toBe(false);
    const withBoth = { ...response, bounds: { status: 'draft' }, order: { status: 'draft' } };
    expect(editResponseSchema.parse(withBoth)).toEqual(withBoth);
    expect(editResponseSchema.safeParse({ ...response, order: { status: 'x' } }).success).toBe(
      false,
    );
  });

  it('reads the bounds query, the order query, or none, and nothing else', () => {
    expect(editQuerySchema.parse({ eventId: ID })).toEqual({ bounds: { eventId: ID } });
    expect(editQuerySchema.parse({ eventId: ID, entityId: OTHER })).toEqual({
      bounds: { eventId: ID, entityId: OTHER },
    });
    expect(editQuerySchema.parse({ order: ID })).toEqual({ order: { eventId: ID } });
    expect(editQuerySchema.parse({})).toEqual({});
    expect(editQuerySchema.safeParse({ entityId: ID }).success).toBe(false);
    expect(editQuerySchema.safeParse({ eventId: ID, order: OTHER }).success).toBe(false);
    expect(editQuerySchema.safeParse({ order: 'not-an-id' }).success).toBe(false);
  });
});
