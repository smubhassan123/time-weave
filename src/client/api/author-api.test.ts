import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WorkspaceEdit } from '@/shared/model';

import { authorApi } from './author-api';

function stubFetch(body: unknown) {
  const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body))));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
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
});
