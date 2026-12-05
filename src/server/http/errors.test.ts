import { describe, expect, it, vi } from 'vitest';

import { RepoError } from '@/server/repo';
import type { RepoErrorKind } from '@/server/repo';
import { WorkspaceEditError } from '@/server/workspace';
import type { WorkspaceEditErrorKind } from '@/server/workspace';
import { apiErrorBodySchema } from '@/shared/model';

import { AppError, STATUS_OF_CODE, errorResponse, toAppError } from './errors';

const repoError = (kind: RepoErrorKind) =>
  new RepoError(kind, { table: 'entities', operation: 'get' }, 'secret detail');

describe('toAppError', () => {
  it('keeps an AppError as it is', () => {
    const error = new AppError('conflict', 'Taken.', [{ path: 'slug', message: 'in use' }]);
    expect(toAppError(error)).toBe(error);
  });

  it.each<[WorkspaceEditErrorKind, string]>([
    ['invalid', 'unprocessable'],
    ['not_found', 'not_found'],
    ['refused', 'conflict'],
    ['conflict', 'conflict'],
  ])('maps a %s workspace edit to %s, listing each problem as type:id', (kind, code) => {
    const error = new WorkspaceEditError(kind, [
      { type: 'event', id: 'e1', reason: 'does not exist' },
    ]);
    expect(toAppError(error)).toMatchObject({
      code,
      details: [{ path: 'event:e1', message: 'does not exist' }],
    });
  });

  it.each<[RepoErrorKind, string]>([
    ['not_found', 'not_found'],
    ['conflict', 'conflict'],
    ['forbidden', 'forbidden'],
    ['reference', 'internal'],
    ['invalid', 'internal'],
    ['immutable', 'internal'],
    ['invalid_data', 'internal'],
    ['database', 'internal'],
  ])('maps a %s repository error to %s', (kind, code) => {
    expect(toAppError(repoError(kind)).code).toBe(code);
  });

  it('turns anything else into internal, without its message', () => {
    const app = toAppError(new Error('password=hunter2'));
    expect(app.code).toBe('internal');
    expect(app.message).not.toContain('hunter2');
  });
});

describe('errorResponse', () => {
  it('answers with the shared error body, the code’s status, and no-store', async () => {
    const response = errorResponse(
      new AppError('bad_request', 'Nope.', [{ path: 'a', message: 'b' }]),
    );
    expect(response.status).toBe(400);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(apiErrorBodySchema.parse(await response.json())).toEqual({
      error: { code: 'bad_request', message: 'Nope.', details: [{ path: 'a', message: 'b' }] },
    });
  });

  it('uses one status per code', () => {
    expect(STATUS_OF_CODE).toEqual({
      bad_request: 400,
      unauthorized: 401,
      forbidden: 403,
      not_found: 404,
      conflict: 409,
      unprocessable: 422,
      rate_limited: 429,
      internal: 500,
    });
  });

  it('logs a server failure and never puts its message in the response', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const response = errorResponse(repoError('database'));
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('secret detail');
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('does not log a refusal the caller can act on', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    errorResponse(new AppError('not_found', 'Gone.'));
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
