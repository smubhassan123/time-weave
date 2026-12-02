import { describe, expect, it } from 'vitest';

import { createOperationRepo } from './operations';
import { createMockClient, expectedQuery, respond, respondError } from './testing/mock-client';

describe('operation repository', () => {
  it('get reads at most one row', async () => {
    const { db, queries } = createMockClient(respond(null));
    expect(await createOperationRepo(db).get('o1')).toBeNull();
    expect(queries).toEqual([
      expectedQuery('operations', ['select'], ['eq', 'id', 'o1'], ['maybeSingle']),
    ]);
  });

  it('listRunning reads the running operations, oldest first', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createOperationRepo(db).listRunning();
    expect(queries).toEqual([
      expectedQuery(
        'operations',
        ['select'],
        ['eq', 'status', 'running'],
        ['order', 'started_at'],
        ['order', 'id'],
        ['range', 0, 999],
      ),
    ]);
  });

  it('listRecent reads the newest operations with a limit', async () => {
    const { db, queries } = createMockClient(respond([]));
    await createOperationRepo(db).listRecent(10);
    expect(queries).toEqual([
      expectedQuery(
        'operations',
        ['select'],
        ['order', 'started_at', { ascending: false }],
        ['order', 'id', { ascending: false }],
        ['limit', 10],
      ),
    ]);
  });

  it('start inserts a running operation', async () => {
    const { db, queries } = createMockClient(respond({ id: 'o1' }));
    await createOperationRepo(db).start({ kind: 'publish', parent_release_id: 'r1' });
    expect(queries).toEqual([
      expectedQuery(
        'operations',
        ['insert', { kind: 'publish', parent_release_id: 'r1', notes: null, status: 'running' }],
        ['select'],
        ['single'],
      ),
    ]);
  });

  it('finish records a success with its release and the caller timestamp', async () => {
    const { db, queries } = createMockClient(respond({ id: 'o1' }));
    await createOperationRepo(db).finish('o1', {
      status: 'succeeded',
      release_id: 'r2',
      finished_at: '2026-03-01T10:00:00Z',
      report: { points: 4 },
    });
    expect(queries).toEqual([
      expectedQuery(
        'operations',
        [
          'update',
          {
            status: 'succeeded',
            finished_at: '2026-03-01T10:00:00Z',
            release_id: 'r2',
            report: { points: 4 },
          },
        ],
        ['eq', 'id', 'o1'],
        ['select'],
        ['maybeSingle'],
      ),
    ]);
  });

  it('finish records a block or failure with its reason', async () => {
    const { db, queries } = createMockClient(respond({ id: 'o1' }));
    await createOperationRepo(db).finish('o1', {
      status: 'blocked',
      failure_reason: 'contradiction',
      finished_at: '2026-03-01T10:00:00Z',
    });
    expect(queries[0]?.calls[0]).toEqual({
      method: 'update',
      args: [
        { status: 'blocked', finished_at: '2026-03-01T10:00:00Z', failure_reason: 'contradiction' },
      ],
    });
  });

  it('finish on an operation that already finished is an immutable error', async () => {
    const { db } = createMockClient(respondError('23001', 'a finished operation is immutable'));
    await expect(
      createOperationRepo(db).finish('o1', {
        status: 'failed',
        failure_reason: 'processing_error',
        finished_at: '2026-03-01T10:00:00Z',
      }),
    ).rejects.toMatchObject({ kind: 'immutable', table: 'operations', operation: 'finish' });
  });
});
