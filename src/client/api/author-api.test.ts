import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorkingCopyRequest, WorkspaceEdit } from '@/shared/model';

import { authorApi } from './author-api';
import { announceWorkspaceChange } from './workspace-channel';

vi.mock('./workspace-channel', () => ({ announceWorkspaceChange: vi.fn() }));

function stubFetch(body: unknown) {
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body))));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(announceWorkspaceChange).mockClear();
});

describe('authorApi', () => {
  it('reads the check from GET /author/check', async () => {
    const fetch = stubFetch({
      status: 'consistent',
      problems: [],
      contradictions: [],
      pendingRuleIds: [],
    });
    const result = await authorApi.check();
    expect(fetch).toHaveBeenCalledWith('/author/check', { method: 'GET', cache: 'no-store' });
    expect(result.ok).toBe(true);
  });

  it('posts an edit to /author/edits and reads the edit and its check', async () => {
    const edit: WorkspaceEdit = {
      summary: 'Edited person “Abu Bakr”',
      operations: [
        {
          op: 'set_readiness',
          type: 'entity',
          id: '00000000-0000-4000-8000-000000000001',
          readiness: 'ready',
        },
      ],
    };
    const fetch = stubFetch({
      edit: {
        editId: '00000000-0000-4000-8000-000000000002',
        changedRecords: [],
        readinessChanges: [],
      },
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
    });
    const result = await authorApi.saveEdit(edit);
    expect(fetch).toHaveBeenCalledWith('/author/edits', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(edit),
    });
    expect(result.ok).toBe(true);
  });

  it('saves with the open event named in the query, and reads the bounds from the answer', async () => {
    const event = '00000000-0000-4000-8000-0000000000e1';
    const entity = '00000000-0000-4000-8000-0000000000a1';
    const fetch = stubFetch({
      edit: { editId: event, changedRecords: [], readinessChanges: [] },
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
      bounds: { status: 'draft' },
    });
    const edit = { summary: 'Edited', operations: [] } as unknown as WorkspaceEdit;
    const result = await authorApi.saveEdit(edit, { bounds: { eventId: event } });
    expect(fetch).toHaveBeenLastCalledWith(
      `/author/edits?eventId=${event}`,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result.ok && result.data.bounds).toEqual({ status: 'draft' });
    await authorApi.saveEdit(edit, { bounds: { eventId: event, entityId: entity } });
    expect(fetch).toHaveBeenLastCalledWith(
      `/author/edits?eventId=${event}&entityId=${entity}`,
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('saves with the order of the open event asked for, and reads it from the answer', async () => {
    const event = '00000000-0000-4000-8000-0000000000e1';
    const fetch = stubFetch({
      edit: { editId: event, changedRecords: [], readinessChanges: [] },
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
      order: { status: 'draft' },
    });
    const edit = { summary: 'Edited', operations: [] } as unknown as WorkspaceEdit;
    const result = await authorApi.saveEdit(edit, { order: { eventId: event } });
    expect(fetch).toHaveBeenLastCalledWith(
      `/author/edits?order=${event}`,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(result.ok && result.data.order).toEqual({ status: 'draft' });
  });

  it('saves without the check with POST /author/edits/unchecked, and announces the change', async () => {
    const fetch = stubFetch({
      edit: {
        editId: '00000000-0000-4000-8000-000000000001',
        changedRecords: [],
        readinessChanges: [],
      },
    });
    const edit = { summary: 'Edited', operations: [] } as unknown as WorkspaceEdit;
    const result = await authorApi.saveEditUnchecked(edit);
    expect(fetch).toHaveBeenCalledWith('/author/edits/unchecked', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(edit),
    });
    expect(result.ok).toBe(true);
    expect(announceWorkspaceChange).toHaveBeenCalledTimes(1);
  });

  it('deletes an entity with POST /author/entities/{id}/delete and reads the check', async () => {
    const fetch = stubFetch({
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
    });
    const result = await authorApi.deleteEntity('00000000-0000-4000-8000-000000000001');
    expect(fetch).toHaveBeenCalledWith(
      '/author/entities/00000000-0000-4000-8000-000000000001/delete',
      { method: 'POST', cache: 'no-store' },
    );
    expect(result.ok).toBe(true);
  });

  it('lets a save made as the page closes finish, with keepalive', async () => {
    const fetch = stubFetch({ edit: { editId: 'x' } });
    const edit: WorkspaceEdit = {
      summary: 's',
      operations: [{ op: 'set_readiness', type: 'entity', id: 'e', readiness: 'ready' }],
    };
    await authorApi.saveEdit(edit, { keepalive: true });
    expect(fetch).toHaveBeenCalledWith(
      '/author/edits',
      expect.objectContaining({ method: 'POST', keepalive: true }),
    );
  });

  it('puts a working copy to /author/working-copies and reads when it was kept', async () => {
    const fetch = stubFetch({ updatedAt: '2026-12-03T10:00:00.000Z' });
    const copy: WorkingCopyRequest = {
      targetType: 'event',
      targetId: '00000000-0000-4000-8000-000000000001',
      field: 'body',
      baseRevision: 2,
      value: {
        schemaVersion: 1,
        doc: { type: 'doc', content: [{ type: 'paragraph' }] },
      },
    };
    const result = await authorApi.saveWorkingCopy(copy);
    expect(fetch).toHaveBeenCalledWith('/author/working-copies', {
      method: 'PUT',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(copy),
    });
    expect(result).toEqual({ ok: true, data: { updatedAt: '2026-12-03T10:00:00.000Z' } });
  });

  it('posts a publish to /author/releases and reads a published answer', async () => {
    const fetch = stubFetch({
      status: 'published',
      operationId: '00000000-0000-4000-8000-000000000003',
      releaseId: '00000000-0000-4000-8000-000000000004',
      number: 13,
      warnings: [],
    });
    const result = await authorApi.publish();
    expect(fetch).toHaveBeenCalledWith(
      '/author/releases',
      expect.objectContaining({ method: 'POST', body: '{}' }),
    );
    expect(result).toMatchObject({ ok: true, data: { status: 'published', number: 13 } });
  });

  it('sends the notes of a publish', async () => {
    const fetch = stubFetch({
      status: 'failed',
      operationId: '00000000-0000-4000-8000-000000000003',
      reason: 'processing_error',
      message: 'No.',
      report: {},
    });
    await authorApi.publish({ notes: 'The Hijra rewritten.' });
    expect(fetch).toHaveBeenCalledWith(
      '/author/releases',
      expect.objectContaining({ body: JSON.stringify({ notes: 'The Hijra rewritten.' }) }),
    );
  });

  it('asks for the bounds of an event, and of one entity at it', async () => {
    const fetch = stubFetch({ status: 'draft' });
    const event = '00000000-0000-4000-8000-0000000000e1';
    const entity = '00000000-0000-4000-8000-0000000000a1';
    expect(await authorApi.bounds({ eventId: event })).toEqual({
      ok: true,
      data: { status: 'draft' },
    });
    expect(fetch).toHaveBeenLastCalledWith(
      `/author/bounds?eventId=${event}`,
      expect.objectContaining({ method: 'GET' }),
    );
    await authorApi.bounds({ eventId: event, entityId: entity });
    expect(fetch).toHaveBeenLastCalledWith(
      `/author/bounds?eventId=${event}&entityId=${entity}`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  describe('telling the preview the workspace changed', () => {
    const ENTITY = '00000000-0000-4000-8000-0000000000a1';
    const EDIT = { summary: 'Edited', operations: [] } as unknown as WorkspaceEdit;

    it('announces a write that succeeded, once, whichever write it is', async () => {
      stubFetch({ edit: { editId: ENTITY, changedRecords: [], readinessChanges: [] } });
      await authorApi.markAllReady({});
      expect(announceWorkspaceChange).toHaveBeenCalledTimes(1);
      stubFetch({
        edit: { editId: ENTITY, changedRecords: [], readinessChanges: [] },
        check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
      });
      await authorApi.saveEdit(EDIT);
      expect(announceWorkspaceChange).toHaveBeenCalledTimes(2);
    });

    it('announces nothing for a write that failed, or for a read', async () => {
      stubFetch({ error: { code: 'conflict', message: 'No.' } });
      vi.stubGlobal('fetch', () =>
        Promise.resolve(
          new Response(JSON.stringify({ error: { code: 'conflict', message: 'No.' } }), {
            status: 409,
          }),
        ),
      );
      expect((await authorApi.saveEdit(EDIT)).ok).toBe(false);
      expect((await authorApi.deleteEntity(ENTITY)).ok).toBe(false);
      stubFetch({
        status: 'consistent',
        problems: [],
        contradictions: [],
        pendingRuleIds: [],
      });
      await authorApi.check();
      expect(announceWorkspaceChange).not.toHaveBeenCalled();
    });
  });
});
