import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';

import { fakeSession } from '@/server/auth/testing/fake-session';
import type { Visitor } from '@/server/auth/testing/fake-session';
import { authorRepositories } from '@/server/author/testing/author-repositories';
import { DEFAULT_PUBLISH_LIMITS } from '@/server/release';
import { publish } from '@/server/release/publish';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { instant, occurrenceDateAt } from '@/server/release/testing/rules';
import { RepoError } from '@/server/repo';
import type * as Repo from '@/server/repo';
import type * as Workspace from '@/server/workspace';
import { WorkspaceEditError } from '@/server/workspace';
import { beforeRule, entityVersion, eventVersion, id } from '@/server/workspace/testing/builders';
import {
  apiErrorBodySchema,
  boundsResponseSchema,
  checkResponseSchema,
  deleteEntityResponseSchema,
  editResponseSchema,
  editSavedSchema,
  discardPreviewSchema,
  eventOrderResponseSchema,
  importResponseSchema,
  pathTimingResponseSchema,
  publishOperationResponseSchema,
  publishResponseSchema,
  authorSessionResponseSchema,
  releaseVerificationSchema,
  hadithCollectionSchema,
  releasesResponseSchema,
  workingCopyDroppedSchema,
  workingCopySavedSchema,
} from '@/shared/model';
import type { WorkspaceEdit } from '@/shared/model';

import { GET as getCheck } from './check/route';
import { GET as getDiscardPreview } from './discard-preview/route';
import { POST as postReady, maxDuration as readyMaxDuration } from './edits/ready/route';
import { POST as postEdit } from './edits/route';
import { POST as postUnchecked } from './edits/unchecked/route';
import { POST as postDeleteEntity } from './entities/[id]/delete/route';
import { GET as getEventOrder } from './event-order/route';
import { POST as postHadithCollection } from './hadith-collections/route';
import { POST as postImport } from './imports/route';
import { GET as getOperation } from './operations/[id]/route';
import { GET as getPathTiming } from './path-timing/route';
import { GET as getVerification } from './releases/[number]/verify/route';
import { GET as getReleases, POST as postRelease, maxDuration } from './releases/route';
import { GET as getSession } from './session/route';
import { POST as postDropWorkingCopy } from './working-copies/drop/route';
import { PUT as putWorkingCopy } from './working-copies/route';

// The session the routes see, the repositories they read, and the services below the routes
// that need the database or the platform.
const state = vi.hoisted(() => {
  const empty: {
    db: unknown;
    repositories: unknown;
    artifacts: unknown;
    files: unknown;
    release: ((number: number) => Promise<unknown>) | undefined;
  } = {
    db: undefined,
    repositories: undefined,
    artifacts: undefined,
    files: undefined,
    release: undefined,
  };
  return empty;
});
const saveEdit = vi.hoisted(() => vi.fn());
const deleteEntity = vi.hoisted(() => vi.fn());
const revalidateTag = vi.hoisted(() => vi.fn());
const warmRelease = vi.hoisted(() => vi.fn());

vi.mock('@/server/supabase/session-client', () => ({
  createSessionClient: () => Promise.resolve(state.db),
}));
vi.mock('@/server/repo', async (importOriginal) => ({
  ...(await importOriginal<typeof Repo>()),
  createRepositories: () => state.repositories,
  createServiceRoleArtifactRepo: () => state.artifacts,
  createServiceRoleAttachmentRepo: () => state.files,
}));
vi.mock('@/server/repo/public-release', () => ({
  getPublishedRelease: (_db: unknown, number: number) => state.release?.(number),
}));
vi.mock('@/server/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof Workspace>()),
  saveEdit: (...args: unknown[]) => saveEdit(...args) as unknown,
  deleteEntity: (...args: unknown[]) => deleteEntity(...args) as unknown,
}));
vi.mock('@/server/env', () => ({
  serverEnv: () => ({ supabaseUrl: 'http://x', supabaseAnonKey: 'a', supabaseServiceRoleKey: 's' }),
}));
vi.mock('@/server/public/warm-release', () => ({
  warmRelease: (...args: unknown[]) => warmRelease(...args) as unknown,
}));
vi.mock('next/cache', () => ({
  revalidateTag: (...args: unknown[]) => revalidateTag(...args) as unknown,
}));

const [ABU_BAKR, ABU_BAKR_LIFE, HIJRA, BADR, DRAFT] = [
  id(1),
  id(2),
  id(10),
  id(11),
  id(12),
] as const;
const EDIT: WorkspaceEdit = {
  summary: 'Mark the Hijra ready',
  operations: [{ op: 'set_readiness', type: 'event', id: HIJRA, readiness: 'ready' }],
};
const IMPORT = {
  fileName: 'sources.json',
  format: 'json',
  text: JSON.stringify({ sources: [{ sourceId: id(40), kind: 'book', title: 'Sīra' }] }),
};
const WORKING_COPY = {
  targetType: 'event',
  targetId: HIJRA,
  field: 'body',
  baseRevision: 1,
  value: {
    schemaVersion: 1,
    doc: {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Draft' }] }],
    },
  },
};
const WORKING_COPY_KEY = { targetType: 'event', targetId: HIJRA, field: 'body' };
const COLLECTION = { key: 'darimi', nameEn: 'Darimi' };
const EDIT_ID = id(90);
const SAVED = {
  editId: EDIT_ID,
  changedRecords: [],
  readinessChanges: [{ type: 'event', id: HIJRA, from: 'draft', to: 'ready' }],
} as const;

function smallWorld(): MemoryRelease {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(id(20), beforeRule(HIJRA, BADR));
  return world;
}

function signIn(visitor: Visitor, world: MemoryRelease = smallWorld()): MemoryRelease {
  state.db = fakeSession(visitor).db;
  state.repositories = authorRepositories(world);
  state.artifacts = { ...world.deps.artifacts, ...world.verifyDeps.artifacts };
  state.files = world.verifyDeps.files;
  state.release = world.verifyDeps.release;
  return world;
}

const request = (method: string, body?: unknown, url = 'http://localhost/author/x') =>
  new Request(url, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const none = { params: Promise.resolve({}) };
const withId = (value: string) => ({ params: Promise.resolve({ id: value }) });
const withNumber = (value: string) => ({ params: Promise.resolve({ number: value }) });

async function json(response: Response): Promise<unknown> {
  return response.json();
}

// Every check, save and publish writes one metric line; the tests read it instead of printing it.
let write: MockInstance<typeof process.stdout.write>;
const metrics = () =>
  write.mock.calls.map(([line]) => JSON.parse(String(line)) as Record<string, unknown>);

beforeEach(() => {
  write = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  saveEdit.mockReset();
  deleteEntity.mockReset();
  revalidateTag.mockReset();
  warmRelease.mockReset();
});

describe('every author route', () => {
  const routes = [
    ['POST /author/edits', () => postEdit(request('POST', EDIT), none)],
    [
      'POST /author/entities/{id}/delete',
      () => postDeleteEntity(request('POST'), withId(ABU_BAKR)),
    ],
    ['POST /author/edits/unchecked', () => postUnchecked(request('POST', EDIT), none)],
    ['POST /author/edits/ready', () => postReady(request('POST', {}), none)],
    ['POST /author/imports', () => postImport(request('POST', IMPORT), none)],
    ['PUT /author/working-copies', () => putWorkingCopy(request('PUT', WORKING_COPY), none)],
    [
      'POST /author/working-copies/drop',
      () => postDropWorkingCopy(request('POST', WORKING_COPY_KEY), none),
    ],
    [
      'GET /author/discard-preview',
      () =>
        getDiscardPreview(
          request('GET', undefined, `http://localhost/author/x?type=event&id=${HIJRA}`),
          none,
        ),
    ],
    [
      'POST /author/hadith-collections',
      () => postHadithCollection(request('POST', COLLECTION), none),
    ],
    ['GET /author/check', () => getCheck(request('GET'), none)],
    [
      'GET /author/event-order',
      () =>
        getEventOrder(
          request('GET', undefined, `http://localhost/author/x?eventId=${HIJRA}`),
          none,
        ),
    ],
    ['GET /author/path-timing', () => getPathTiming(request('GET'), none)],
    ['GET /author/session', () => getSession(request('GET'), none)],
    ['POST /author/releases', () => postRelease(request('POST', {}), none)],
    ['GET /author/releases', () => getReleases(request('GET'), none)],
    ['GET /author/operations/{id}', () => getOperation(request('GET'), withId(id(1)))],
    [
      'GET /author/releases/{number}/verify',
      () => getVerification(request('GET'), withNumber('1')),
    ],
  ] as const;

  it.each(routes)('%s rejects a visitor with no session as 401', async (_name, call) => {
    const world = signIn('anonymous');
    const response = await call();
    expect(response.status).toBe(401);
    expect(apiErrorBodySchema.parse(await json(response)).error.code).toBe('unauthorized');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(world.log).toEqual([]);
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it.each(routes)(
    '%s rejects a signed-in user who is not the author as 403',
    async (_name, call) => {
      const world = signIn('other-user');
      const response = await call();
      expect(response.status).toBe(403);
      expect(apiErrorBodySchema.parse(await json(response)).error.code).toBe('forbidden');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(world.log).toEqual([]);
      expect(world.operations).toEqual([]);
      expect(saveEdit).not.toHaveBeenCalled();
    },
  );

  it.each(routes)('%s answers the author, and is never stored', async (_name, call) => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const response = await call();
    expect(response.status).not.toBe(401);
    expect(response.status).not.toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});

describe('GET /author/path-timing', () => {
  it('answers the windows of the events of the next release', async () => {
    signIn('author');
    const response = await getPathTiming(request('GET'), none);

    expect(response.status).toBe(200);
    const body = pathTimingResponseSchema.parse(await json(response));
    expect(body.status).toBe('available');
    expect(body.status === 'available' && body.events.map((event) => event.eventId).sort()).toEqual(
      [ABU_BAKR_LIFE, HIJRA, BADR].sort(),
    );
  });
});

describe('GET /author/event-order', () => {
  it('answers how the rules order the event against the events near it', async () => {
    signIn('author');
    const response = await getEventOrder(
      request('GET', undefined, `http://localhost/author/event-order?eventId=${HIJRA}`),
      none,
    );

    expect(response.status).toBe(200);
    const body = eventOrderResponseSchema.parse(await json(response));
    expect(body.status === 'available' && body.related.map((event) => event.eventId)).toEqual([
      BADR,
    ]);
  });

  it('answers 400 for a request that names no event', async () => {
    signIn('author');
    const response = await getEventOrder(request('GET'), none);
    expect(response.status).toBe(400);
  });
});

describe('POST /author/edits', () => {
  it('saves the batch and returns the saved edit with its check status', async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const response = await postEdit(request('POST', EDIT), none);

    expect(response.status).toBe(200);
    const body = editResponseSchema.parse(await json(response));
    expect(body).toEqual({
      edit: SAVED,
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
    });
    expect(saveEdit).toHaveBeenCalledOnce();
    const [deps, saved] = saveEdit.mock.calls[0] as [{ now: () => string }, WorkspaceEdit];
    expect(saved).toEqual(EDIT);
    expect(deps.now()).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
  });

  it('saves an edit that makes the rules contradict, and says so', async () => {
    const world = smallWorld();
    world.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    world.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    signIn('author', world);
    saveEdit.mockResolvedValue(SAVED);
    const body = editResponseSchema.parse(await json(await postEdit(request('POST', EDIT), none)));
    expect(body.edit.editId).toBe(EDIT_ID);
    expect(body.check.status).toBe('contradiction');
    expect(body.check.contradictions).toHaveLength(1);
  });

  it('reports the problems of an edit that leaves the workspace invalid', async () => {
    const world = smallWorld();
    world.event(DRAFT, eventVersion(DRAFT, 'The Truce'), { readiness: 'draft' });
    world.rule(id(24), beforeRule(HIJRA, DRAFT));
    signIn('author', world);
    saveEdit.mockResolvedValue(SAVED);
    const body = editResponseSchema.parse(await json(await postEdit(request('POST', EDIT), none)));
    expect(body.check.status).toBe('invalid');
    expect(body.check.problems[0]).toMatchObject({ code: 'draft' });
  });

  it('answers 422 with every problem when the service refuses the edit', async () => {
    signIn('author');
    saveEdit.mockRejectedValue(
      new WorkspaceEditError('invalid', [{ type: 'event', id: HIJRA, reason: 'does not exist' }]),
    );
    const response = await postEdit(request('POST', EDIT), none);
    expect(response.status).toBe(422);
    expect(apiErrorBodySchema.parse(await json(response)).error.details).toEqual([
      { path: `event:${HIJRA}`, message: 'does not exist' },
    ]);
  });

  it('answers 400 when the body is not a workspace edit, and saves nothing', async () => {
    signIn('author');
    const response = await postEdit(request('POST', { summary: '', operations: [] }), none);
    expect(response.status).toBe(400);
    expect(saveEdit).not.toHaveBeenCalled();
  });
});

describe('POST /author/edits?eventId=', () => {
  it("also answers with the event's bounds, from the same plan as the check", async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const response = await postEdit(
      request('POST', EDIT, `http://localhost/author/edits?eventId=${HIJRA}&entityId=${ABU_BAKR}`),
      none,
    );

    expect(response.status).toBe(200);
    const body = editResponseSchema.parse(await json(response));
    expect(body.check.status).toBe('consistent');
    expect(boundsResponseSchema.parse(body.bounds)).toEqual({
      status: 'available',
      dates: null,
      age: null,
    });
  });

  it("answers with the event's order, from the same plan as the check, for ?order=", async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const response = await postEdit(
      request('POST', EDIT, `http://localhost/author/edits?order=${HIJRA}`),
      none,
    );

    expect(response.status).toBe(200);
    const body = editResponseSchema.parse(await json(response));
    expect(body.check.status).toBe('consistent');
    expect(body).not.toHaveProperty('bounds');
    expect(eventOrderResponseSchema.parse(body.order).status).toBe('available');
    expect(metrics()).toContainEqual(
      expect.objectContaining({ metric: 'author_save', checked: true, bounds: false, order: true }),
    );
  });

  it('answers 400 for a query that names both an event for its bounds and one for its order', async () => {
    signIn('author');
    const response = await postEdit(
      request('POST', EDIT, `http://localhost/author/edits?eventId=${HIJRA}&order=${HIJRA}`),
      none,
    );
    expect(response.status).toBe(400);
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('answers 400 for a query that names an entity but no event, and saves nothing', async () => {
    signIn('author');
    const response = await postEdit(
      request('POST', EDIT, `http://localhost/author/edits?entityId=${ABU_BAKR}`),
      none,
    );
    expect(response.status).toBe(400);
    expect(saveEdit).not.toHaveBeenCalled();
  });
});

describe('POST /author/edits/unchecked', () => {
  it('saves the same edit, answers with it and no check, and plans nothing', async () => {
    const world = signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const repos = state.repositories as ReturnType<typeof authorRepositories>;
    const read = vi.spyOn(repos.roles, 'list');
    const response = await postUnchecked(request('POST', EDIT), none);

    expect(response.status).toBe(200);
    const body = await json(response);
    expect(editSavedSchema.parse(body).edit).toEqual(SAVED);
    expect(body).not.toHaveProperty('check');
    expect(saveEdit).toHaveBeenCalledOnce();
    expect((saveEdit.mock.calls[0] as [unknown, WorkspaceEdit])[1]).toEqual(EDIT);
    // The plan reads the roles; a save with no check reads none of the workspace.
    expect(read).not.toHaveBeenCalled();
    expect(world.log).toEqual([]);
    expect(metrics()).toEqual([
      expect.objectContaining({
        metric: 'author_save',
        checked: false,
        bounds: false,
        order: false,
      }),
    ]);
  });

  it('plans once where the default route plans once, and the default route still answers the check', async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const repos = state.repositories as ReturnType<typeof authorRepositories>;
    const read = vi.spyOn(repos.roles, 'list');
    const body = editResponseSchema.parse(await json(await postEdit(request('POST', EDIT), none)));
    expect(body.check.status).toBe('consistent');
    expect(read).toHaveBeenCalledOnce();
  });

  it('refuses what the default route refuses: the edit schema and the service rules', async () => {
    signIn('author');
    expect(
      (await postUnchecked(request('POST', { summary: '', operations: [] }), none)).status,
    ).toBe(400);
    saveEdit.mockRejectedValue(
      new WorkspaceEditError('invalid', [{ type: 'event', id: HIJRA, reason: 'does not exist' }]),
    );
    expect((await postUnchecked(request('POST', EDIT), none)).status).toBe(422);
  });
});

describe('the stage timing lines', () => {
  it('a check, a save and a publish each write one line with their stages, reads and rows', async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    await getCheck(request('GET'), none);
    await postEdit(request('POST', EDIT), none);
    await postRelease(request('POST', {}), none);

    const lines = metrics();
    expect(lines.map((line) => line.metric)).toEqual([
      'author_check',
      'author_save',
      'author_publish',
    ]);
    for (const line of lines) {
      expect(line).toEqual(
        expect.objectContaining({
          totalMs: expect.any(Number) as number,
          signInMs: expect.any(Number) as number,
          manifestMs: expect.any(Number) as number,
          requests: expect.any(Number) as number,
          rows: expect.any(Number) as number,
        }),
      );
    }
    expect(lines[0]).toMatchObject({ status: 'consistent', solveMs: expect.any(Number) as number });
    expect(lines[1]).toMatchObject({
      checked: true,
      bounds: false,
      order: false,
      saveMs: expect.any(Number) as number,
    });
    expect(lines[2]).toMatchObject({ status: 'published', writeMs: expect.any(Number) as number });
  });
});

describe('POST /author/entities/{id}/delete', () => {
  it('deletes the entity and answers with the check', async () => {
    signIn('author');
    const response = await postDeleteEntity(request('POST'), withId(ABU_BAKR));

    expect(response.status).toBe(200);
    expect(deleteEntityResponseSchema.parse(await json(response))).toEqual({
      check: { status: 'consistent', problems: [], contradictions: [], pendingRuleIds: [] },
    });
    expect(deleteEntity).toHaveBeenCalledOnce();
    expect(deleteEntity.mock.calls[0]?.[1]).toBe(ABU_BAKR);
  });

  it('answers 409 with each reason when the entity cannot be deleted', async () => {
    signIn('author');
    deleteEntity.mockRejectedValue(
      new WorkspaceEditError('refused', [
        { type: 'release', id: id(50), reason: 'is release 2 that holds this entity' },
      ]),
    );
    const response = await postDeleteEntity(request('POST'), withId(ABU_BAKR));
    expect(response.status).toBe(409);
    expect(apiErrorBodySchema.parse(await json(response)).error.details).toEqual([
      { path: `release:${id(50)}`, message: 'is release 2 that holds this entity' },
    ]);
  });

  it('answers 404 for an entity that does not exist, and 400 for an address that is no id', async () => {
    signIn('author');
    deleteEntity.mockRejectedValue(
      new WorkspaceEditError('not_found', [
        { type: 'entity', id: id(99), reason: 'does not exist' },
      ]),
    );
    expect((await postDeleteEntity(request('POST'), withId(id(99)))).status).toBe(404);
    deleteEntity.mockReset();
    expect((await postDeleteEntity(request('POST'), withId('abu-bakr'))).status).toBe(400);
    expect(deleteEntity).not.toHaveBeenCalled();
  });
});

describe('POST /author/edits/ready', () => {
  function withDrafts(): MemoryRelease {
    const world = smallWorld();
    world.event(DRAFT, eventVersion(DRAFT, 'The Truce'), { readiness: 'draft' });
    return signIn('author', world);
  }

  it('saves one edit that marks every draft ready, and answers with it and no check', async () => {
    withDrafts();
    saveEdit.mockResolvedValue(SAVED);
    const response = await postReady(request('POST', {}), none);

    expect(response.status).toBe(200);
    expect(editSavedSchema.parse(await json(response)).edit).toEqual(SAVED);
    expect(saveEdit).toHaveBeenCalledOnce();
    const [, saved] = saveEdit.mock.calls[0] as [unknown, WorkspaceEdit];
    expect(saved).toEqual({
      summary: 'Marked 1 item ready',
      operations: [{ op: 'set_readiness', type: 'event', id: DRAFT, readiness: 'ready' }],
    });
  });

  it('marks the drafts of one type, and answers 422 when that type has none', async () => {
    withDrafts();
    saveEdit.mockResolvedValue(SAVED);
    expect((await postReady(request('POST', { type: 'event' }), none)).status).toBe(200);
    saveEdit.mockClear();

    const response = await postReady(request('POST', { type: 'passage' }), none);
    expect(response.status).toBe(422);
    expect(apiErrorBodySchema.parse(await json(response)).error.code).toBe('unprocessable');
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('answers 400 for a type that is not marked ready, and may run for a minute', async () => {
    withDrafts();
    const response = await postReady(request('POST', { type: 'source' }), none);
    expect(response.status).toBe(400);
    expect(saveEdit).not.toHaveBeenCalled();
    expect(readyMaxDuration).toBe(60);
  });
});

describe('POST /author/imports', () => {
  it('saves what the file adds as one edit, and answers with the report and the check', async () => {
    signIn('author');
    saveEdit.mockResolvedValue(SAVED);
    const response = await postImport(request('POST', IMPORT), none);

    expect(response.status).toBe(200);
    const body = importResponseSchema.parse(await json(response));
    expect(body).toMatchObject({
      fileName: 'sources.json',
      status: 'imported',
      added: { source: 1 },
      editId: EDIT_ID,
    });
    expect(body).not.toHaveProperty('check');
    expect(saveEdit).toHaveBeenCalledOnce();
    const [, saved] = saveEdit.mock.calls[0] as [unknown, WorkspaceEdit];
    expect(saved.summary).toBe('Import sources.json');
    expect(saved.operations).toHaveLength(1);
    expect(saved.operations[0]).toMatchObject({
      op: 'save_source',
      sourceId: id(40),
      version: { title: 'Sīra' },
    });
  });

  it('answers a file with a bad row as a report, and saves nothing', async () => {
    signIn('author');
    const text = JSON.stringify({
      sources: [{ sourceId: id(40), kind: 'book' }, { sourceId: 'x' }],
    });
    const response = await postImport(request('POST', { ...IMPORT, text }), none);

    expect(response.status).toBe(200);
    const body = importResponseSchema.parse(await json(response));
    expect(body.status).toBe('rejected');
    expect(body.errors.map(({ row, column }) => [row, column])).toEqual([[2, 'sourceId']]);
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('answers a refused edit as a report on the row, and 400 for a request that is not a file', async () => {
    signIn('author');
    saveEdit.mockRejectedValue(
      new WorkspaceEditError('invalid', [{ type: 'source', id: id(40), reason: 'refused' }]),
    );
    const refused = await postImport(request('POST', IMPORT), none);
    expect(refused.status).toBe(200);
    expect(importResponseSchema.parse(await json(refused))).toMatchObject({
      status: 'rejected',
      errors: [{ section: 'sources', row: 1, column: null, message: 'refused' }],
    });
    saveEdit.mockReset();
    expect((await postImport(request('POST', { ...IMPORT, format: 'xml' }), none)).status).toBe(
      400,
    );
    expect(
      (await postImport(request('POST', { ...IMPORT, text: 'x'.repeat(2_000_001) }), none)).status,
    ).toBe(400);
    expect(saveEdit).not.toHaveBeenCalled();
  });
});

describe('GET /author/session', () => {
  it('tells the author so, for the pages that show author buttons', async () => {
    signIn('author');
    const response = await getSession(request('GET'), none);
    expect(response.status).toBe(200);
    expect(authorSessionResponseSchema.parse(await json(response))).toEqual({ author: true });
  });
});

describe('PUT /author/working-copies', () => {
  const save = vi.fn((copy: { updated_at: string }) => Promise.resolve(copy));

  beforeEach(() => {
    save.mockClear();
    signIn('author');
    state.repositories = { workingCopies: { save } };
  });

  it('keeps the text of the field, started from its revision, and writes no version', async () => {
    const response = await putWorkingCopy(request('PUT', WORKING_COPY), none);
    expect(response.status).toBe(200);
    const { updatedAt } = workingCopySavedSchema.parse(await json(response));
    expect(updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    expect(save).toHaveBeenCalledWith({
      target_type: 'event',
      target_id: HIJRA,
      field: 'body',
      doc: WORKING_COPY.value.doc,
      schema_version: 1,
      base_revision: 1,
      updated_at: updatedAt,
    });
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('keeps the note of a passage, which takes the tools of an account (FU-188)', async () => {
    const note = { ...WORKING_COPY, targetType: 'passage', targetId: id(40), field: 'note' };
    const response = await putWorkingCopy(request('PUT', note), none);
    expect(response.status).toBe(200);
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ target_type: 'passage', target_id: id(40), field: 'note' }),
    );
    const heading = {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'x' }],
    };
    const withHeading = {
      ...note,
      value: { schemaVersion: 2, doc: { type: 'doc', content: [heading] } },
    };
    expect((await putWorkingCopy(request('PUT', withHeading), none)).status).toBe(400);
  });

  it('answers 400 and keeps nothing for a document the field does not allow', async () => {
    const heading = {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'x' }],
    };
    const asNarrative = {
      ...WORKING_COPY,
      targetType: 'participation',
      field: 'narrative',
      value: { schemaVersion: 1, doc: { type: 'doc', content: [heading] } },
    };
    for (const body of [
      asNarrative,
      { ...WORKING_COPY, value: { schemaVersion: 1, doc: { type: 'doc', content: [] } } },
      { ...WORKING_COPY, field: 'summary' },
    ]) {
      const response = await putWorkingCopy(request('PUT', body), none);
      expect(response.status).toBe(400);
    }
    expect(save).not.toHaveBeenCalled();
  });
});

describe('POST /author/working-copies/drop', () => {
  const remove = vi.fn((..._key: string[]) => Promise.resolve());

  beforeEach(() => {
    remove.mockClear();
    signIn('author');
    state.repositories = { workingCopies: { remove } };
  });

  it('forgets the kept text of the field and writes no version', async () => {
    const response = await postDropWorkingCopy(request('POST', WORKING_COPY_KEY), none);
    expect(response.status).toBe(200);
    expect(workingCopyDroppedSchema.parse(await json(response))).toEqual({ dropped: true });
    expect(remove).toHaveBeenCalledWith('event', HIJRA, 'body');
    expect(saveEdit).not.toHaveBeenCalled();
  });

  it('answers 400 and forgets nothing for a field or a record the model does not know', async () => {
    for (const body of [
      { ...WORKING_COPY_KEY, field: 'summary' },
      { ...WORKING_COPY_KEY, targetType: 'source' },
      { ...WORKING_COPY_KEY, targetId: 'not-an-id' },
      { targetType: 'event', targetId: HIJRA },
    ]) {
      expect((await postDropWorkingCopy(request('POST', body), none)).status).toBe(400);
    }
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('GET /author/discard-preview', () => {
  const previewOf = (query: string) =>
    getDiscardPreview(request('GET', undefined, `http://localhost/author/x?${query}`), none);

  it('says what discarding would do, from the release the item is pinned in', async () => {
    const world = signIn('author');
    expect((await publish(world.publishDeps, { notes: null })).status).toBe('published');
    world.revise('event_versions', HIJRA, { title: 'The Migration' });

    const response = await previewOf(`type=event&id=${HIJRA}`);

    expect(response.status).toBe(200);
    expect(discardPreviewSchema.parse(await json(response))).toEqual({
      release: 1,
      fields: ['Title'],
      restored: [],
      removed: [],
      backOnSite: false,
    });
  });

  it('answers 422 for an item with no changes, and for one the release never held', async () => {
    const world = signIn('author');
    expect((await publish(world.publishDeps, { notes: null })).status).toBe('published');
    world.event(id(13), eventVersion(id(13), 'The Treaty'));

    expect((await previewOf(`type=event&id=${BADR}`)).status).toBe(422);
    expect((await previewOf(`type=event&id=${id(13)}`)).status).toBe(422);
  });

  it('answers 400 for a query that names no item, or a kind that has no readiness', async () => {
    signIn('author');
    for (const query of ['', `type=event`, `type=source&id=${HIJRA}`, `type=event&id=nope`]) {
      expect((await previewOf(query)).status).toBe(400);
    }
  });
});

describe('POST /author/hadith-collections', () => {
  const addCollection = vi.fn((row: { key: string; name_en: string }) =>
    Promise.resolve({ ...row, name_ar: null, created_at: '2026-01-01T00:00:00Z' }),
  );

  beforeEach(() => {
    addCollection.mockClear();
    signIn('author');
    state.repositories = { passages: { addCollection } };
  });

  it('adds the collection and answers with it', async () => {
    const response = await postHadithCollection(request('POST', COLLECTION), none);
    expect(response.status).toBe(200);
    expect(hadithCollectionSchema.parse(await json(response))).toEqual({
      key: 'darimi',
      nameEn: 'Darimi',
      nameAr: null,
    });
    expect(addCollection).toHaveBeenCalledWith({ key: 'darimi', name_en: 'Darimi' });
  });

  it('answers 400 and adds nothing for a key or a name the model refuses', async () => {
    for (const body of [
      { key: 'Sunan 2', nameEn: 'Sunan' },
      { key: 'sunan', nameEn: '  ' },
      { key: 'sunan' },
      { ...COLLECTION, nameAr: 'x' },
    ]) {
      expect((await postHadithCollection(request('POST', body), none)).status).toBe(400);
    }
    expect(addCollection).not.toHaveBeenCalled();
  });

  it('answers 409 for a key that is taken', async () => {
    addCollection.mockRejectedValueOnce(
      new RepoError(
        'conflict',
        { table: 'hadith_collections', operation: 'addCollection' },
        'taken',
      ),
    );
    const response = await postHadithCollection(request('POST', COLLECTION), none);
    expect(response.status).toBe(409);
  });
});

describe('GET /author/check', () => {
  it('answers with the workspace check', async () => {
    signIn('author');
    const response = await getCheck(request('GET'), none);
    expect(checkResponseSchema.parse(await json(response))).toEqual({
      status: 'consistent',
      problems: [],
      contradictions: [],
      pendingRuleIds: [],
    });
  });

  it('reports a contradiction and writes nothing', async () => {
    const world = smallWorld();
    world.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    world.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    signIn('author', world);
    const body = checkResponseSchema.parse(await json(await getCheck(request('GET'), none)));
    expect(body.status).toBe('contradiction');
    expect(world.log).toEqual([]);
  });
});

describe('GET /author/releases/{number}/verify', () => {
  it('checks that a published release reproduces, and reports what a lost file breaks', async () => {
    const world = signIn('author');
    world.asset(id(30));
    world.eventAsset(HIJRA, id(30), { caption: 'The route', classification: 'map' });
    await postRelease(request('POST', {}), none);

    const whole = await getVerification(request('GET'), withNumber('1'));
    expect(whole.status).toBe(200);
    expect(whole.headers.get('cache-control')).toBe('no-store');
    expect(releaseVerificationSchema.parse(await json(whole))).toMatchObject({
      release: 1,
      reproduced: true,
      mismatches: [],
      missingAssets: [],
    });

    world.storedFiles.delete(`assets/${id(30)}`);
    const lost = await getVerification(request('GET'), withNumber('1'));
    expect(lost.status).toBe(200);
    expect(releaseVerificationSchema.parse(await json(lost))).toMatchObject({
      reproduced: false,
      missingAssets: [{ assetId: id(30), reason: 'no_file' }],
    });
  });

  it('answers 400 for a number that is not a release number', async () => {
    signIn('author');
    expect((await getVerification(request('GET'), withNumber('0'))).status).toBe(400);
    expect((await getVerification(request('GET'), withNumber('one'))).status).toBe(400);
  });
});

describe('publishing and its history', () => {
  it('publishes, and the operation and the release list tell the same story', async () => {
    const world = signIn('author');
    const response = await postRelease(request('POST', { notes: 'First release' }), none);
    expect(response.status).toBe(200);
    const outcome = publishResponseSchema.parse(await json(response));
    if (outcome.status !== 'published') {
      throw new Error('expected a published release');
    }
    expect(outcome.number).toBe(1);
    expect(world.siteState.current_release_id).toBe(outcome.releaseId);
    expect(revalidateTag).toHaveBeenCalledWith('current-release', { expire: 0 });
    // The pages of the new release are warmed once it is live, in the same request.
    expect(warmRelease).toHaveBeenCalledExactlyOnceWith(1);

    const operation = publishOperationResponseSchema.parse(
      await json(await getOperation(request('GET'), withId(outcome.operationId))),
    );
    expect(operation).toMatchObject({
      id: outcome.operationId,
      kind: 'publish',
      status: 'succeeded',
      failureReason: null,
      releaseId: outcome.releaseId,
      parentReleaseId: null,
      notes: 'First release',
    });
    expect(operation.finishedAt).not.toBeNull();

    await postRelease(request('POST', {}), none);
    const list = releasesResponseSchema.parse(await json(await getReleases(request('GET'), none)));
    expect(list.releases.map((release) => [release.number, release.notes])).toEqual([
      [2, null],
      [1, 'First release'],
    ]);
  });

  it('answers a blocked publish as data, and the operation keeps the problems', async () => {
    const world = smallWorld();
    world.event(DRAFT, eventVersion(DRAFT, 'The Truce'), { readiness: 'draft' });
    world.rule(id(24), beforeRule(HIJRA, DRAFT));
    signIn('author', world);
    const response = await postRelease(request('POST', {}), none);
    expect(response.status).toBe(200);
    const outcome = publishResponseSchema.parse(await json(response));
    expect(outcome).toMatchObject({ status: 'blocked', reason: 'validation' });
    expect(world.siteState.current_release_id).toBeNull();

    const operation = publishOperationResponseSchema.parse(
      await json(
        await getOperation(
          request('GET'),
          withId('operationId' in outcome ? outcome.operationId : ''),
        ),
      ),
    );
    expect(operation).toMatchObject({ status: 'blocked', failureReason: 'validation' });
    expect(operation.report).toHaveProperty('problems');
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(warmRelease).not.toHaveBeenCalled();
  });

  it('answers a contradiction as a blocked publish with the contradictions', async () => {
    const world = smallWorld();
    world.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    world.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    signIn('author', world);
    const outcome = publishResponseSchema.parse(
      await json(await postRelease(request('POST', {}), none)),
    );
    expect(outcome).toMatchObject({ status: 'blocked', reason: 'contradiction' });
  });

  it('answers 400 for a body that is not a publish request', async () => {
    signIn('author');
    const response = await postRelease(request('POST', { notes: 5 }), none);
    expect(response.status).toBe(400);
  });

  it('lists no releases before the first publish', async () => {
    signIn('author');
    expect(await json(await getReleases(request('GET'), none))).toEqual({ releases: [] });
  });

  it('answers 404 for a publish that does not exist and 400 for an id that is not one', async () => {
    signIn('author');
    const missing = await getOperation(request('GET'), withId(id(99)));
    expect(missing.status).toBe(404);
    expect(apiErrorBodySchema.parse(await json(missing)).error.code).toBe('not_found');
    const malformed = await getOperation(request('GET'), withId('not-a-uuid'));
    expect(malformed.status).toBe(400);
  });

  it('may run longer than the publish’s own runtime limit, so the platform does not cut it off', () => {
    expect(maxDuration * 1000).toBeGreaterThan(DEFAULT_PUBLISH_LIMITS.maxRuntimeMs);
  });
});
