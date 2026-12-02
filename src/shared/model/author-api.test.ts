import { describe, expect, it } from 'vitest';

import {
  checkResponseSchema,
  editResponseSchema,
  publishOperationResponseSchema,
  publishRequestSchema,
  publishResponseSchema,
  releasesResponseSchema,
} from './author-api';

const ID = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';
const CONSISTENT = { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] };
const TIME = '2026-12-02T10:00:00.123456+00:00';

describe('the author API responses', () => {
  it('reads a check, and refuses a status it does not know', () => {
    expect(checkResponseSchema.parse(CONSISTENT)).toEqual(CONSISTENT);
    expect(checkResponseSchema.safeParse({ ...CONSISTENT, status: 'fine' }).success).toBe(false);
    expect(checkResponseSchema.safeParse({ ...CONSISTENT, extra: 1 }).success).toBe(false);
  });

  it('reads a contradiction with a built-in rule in it', () => {
    const check = {
      status: 'contradiction',
      problems: [],
      pendingRuleIds: [],
      contradictions: [
        {
          groupId: 'group-1',
          eventIds: [ID],
          rules: [
            { id: OTHER, revision: 2 },
            { id: `builtin:momentary:${ID}`, revision: null },
          ],
          chain: { steps: [], ruleIds: [OTHER] },
          message: 'The timing rules around The Hijra cannot all hold together',
        },
      ],
    };
    expect(checkResponseSchema.parse(check)).toEqual(check);
  });

  it('reads an edit with its check', () => {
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
  });

  it('reads a publish request with or without notes', () => {
    expect(publishRequestSchema.parse({})).toEqual({});
    expect(publishRequestSchema.parse({ notes: null })).toEqual({ notes: null });
    expect(publishRequestSchema.safeParse({ notes: 3 }).success).toBe(false);
    expect(publishRequestSchema.safeParse({ note: 'typo' }).success).toBe(false);
  });

  it.each([
    {
      status: 'published',
      operationId: ID,
      releaseId: OTHER,
      number: 3,
      warnings: [
        { code: 'normalization_pending', ruleId: OTHER, message: 'pending' },
        { code: 'cache_purge_failed', message: 'failed' },
      ],
    },
    { status: 'blocked', operationId: ID, reason: 'validation', problems: [] },
    { status: 'blocked', operationId: ID, reason: 'contradiction', problems: [] },
    {
      status: 'failed',
      operationId: ID,
      reason: 'stale_parent',
      message: 'Another publish moved the live release first.',
      report: { durationMs: 12 },
    },
  ])('reads every way a publish ends: $status $reason', (outcome) => {
    expect(publishResponseSchema.parse(outcome)).toEqual(outcome);
  });

  it('refuses a publish answer that mixes endings', () => {
    expect(
      publishResponseSchema.safeParse({
        status: 'published',
        operationId: ID,
        reason: 'validation',
      }).success,
    ).toBe(false);
    expect(
      publishResponseSchema.safeParse({
        status: 'blocked',
        operationId: ID,
        reason: 'other',
        problems: [],
      }).success,
    ).toBe(false);
  });

  it('reads an operation whether it is running or finished', () => {
    const running = {
      id: ID,
      kind: 'publish',
      status: 'running',
      failureReason: null,
      report: {},
      startedAt: TIME,
      finishedAt: null,
      releaseId: null,
      parentReleaseId: null,
      notes: null,
    };
    expect(publishOperationResponseSchema.parse(running)).toEqual(running);
    const failed = {
      ...running,
      status: 'failed',
      failureReason: 'resource_limit',
      finishedAt: TIME,
    };
    expect(publishOperationResponseSchema.parse(failed)).toEqual(failed);
    expect(publishOperationResponseSchema.safeParse({ ...running, kind: 'import' }).success).toBe(
      false,
    );
  });

  it('reads the release list, with a number and a publication time on every release', () => {
    const list = { releases: [{ id: ID, number: 1, notes: null, publishedAt: TIME }] };
    expect(releasesResponseSchema.parse(list)).toEqual(list);
    expect(
      releasesResponseSchema.safeParse({
        releases: [{ id: ID, number: null, notes: null, publishedAt: TIME }],
      }).success,
    ).toBe(false);
  });
});
