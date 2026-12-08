import { describe, expect, it, vi } from 'vitest';

import { createStageTimer } from '@/server/helpers/stage-timer';
import type { StageTimings } from '@/server/helpers/stage-timer';
import { RepoError } from '@/server/repo';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { publish } from './publish';
import type { PublishDeps, PublishOutcome } from './publish';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';

const REQUEST = { notes: 'First' };
const [ABU_BAKR, ABU_BAKR_LIFE, ALI, ALI_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, RULE] = [id(10), id(11), id(20)] as const;

/** Two people and two events with one rule: the smallest release with something to check. */
function smallWorld(): MemoryRelease {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(RULE, beforeRule(HIJRA, BADR));
  return world;
}

function published(outcome: PublishOutcome) {
  if (outcome.status !== 'published') {
    throw new Error(`expected published, got ${JSON.stringify(outcome).slice(0, 400)}`);
  }
  return outcome;
}

function failed(outcome: PublishOutcome) {
  if (outcome.status !== 'failed') {
    throw new Error(`expected failed, got ${JSON.stringify(outcome).slice(0, 400)}`);
  }
  return outcome;
}

const publishedReleases = (world: MemoryRelease) =>
  world.releases.filter((release) => release.published_at !== null);

/** Nothing moved: no pointer, no published release, and the candidate (if any) has no number. */
function expectUnreachable(world: MemoryRelease) {
  expect(world.siteState.current_release_id).toBeNull();
  expect(publishedReleases(world)).toEqual([]);
  expect(world.releases.every((release) => release.number === null)).toBe(true);
}

describe('publishing a release', () => {
  it('moves the pointer to a numbered release and finishes the operation as succeeded', async () => {
    const world = smallWorld();
    const purgeCache = vi.fn(() => Promise.resolve());
    const outcome = published(await publish({ ...world.publishDeps, purgeCache }, REQUEST));

    expect(outcome).toMatchObject({ number: 1, warnings: [] });
    expect(world.releases).toHaveLength(1);
    expect(world.releases[0]).toMatchObject({
      id: outcome.releaseId,
      number: 1,
      parent_release_id: null,
      notes: 'First',
    });
    expect(world.releases[0]?.published_at).not.toBeNull();
    expect(world.siteState.current_release_id).toBe(outcome.releaseId);
    expect(world.operations).toHaveLength(1);
    expect(world.operations[0]).toMatchObject({
      id: outcome.operationId,
      kind: 'publish',
      status: 'succeeded',
      release_id: outcome.releaseId,
      parent_release_id: null,
      notes: 'First',
    });
    expect(purgeCache).toHaveBeenCalledTimes(1);
  });

  it('moves the pointer only after everything of the candidate is written', async () => {
    const world = smallWorld();
    published(await publish(world.publishDeps, REQUEST));
    expect(world.log.slice(-2)).toEqual(['link', 'advance']);
  });

  it('records what the build did: duration, sizes, reused and new results', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const slow: PublishDeps = {
      ...deps,
      repos: {
        ...deps.repos,
        results: {
          ...deps.repos.results,
          write: (...args) => {
            world.clock.ms += 250;
            return deps.repos.results.write(...args);
          },
        },
      },
    };
    published(await publish(slow, REQUEST));
    // Two lifespans and the two linked events make three groups: three results of 250 ms each.
    // The solver's own latency is a real clock reading: some number, not the fake clock's.
    expect(world.operations[0]?.report).toEqual({
      solveMs: expect.any(Number) as number,
      durationMs: 750,
      groups: 3,
      totalPoints: 8,
      totalEdges: 7,
      largestGroupPoints: 4,
      largestGroupEdges: 5,
      reusedResults: 0,
      newResults: 3,
      warnings: [],
      // The stage timings are checked below.
      timings: expect.anything() as unknown,
    });

    // The next publish reuses every stored result.
    published(await publish(world.publishDeps, REQUEST));
    expect(world.operations[1]?.report).toMatchObject({ reusedResults: 3, newResults: 0 });
  });

  it('a second publish follows the first: its parent is the live release, its number is 2', async () => {
    const world = smallWorld();
    const first = published(await publish(world.publishDeps, REQUEST));
    const second = published(await publish(world.publishDeps, { notes: null }));
    expect(second.number).toBe(2);
    expect(world.releases.find((release) => release.id === second.releaseId)).toMatchObject({
      parent_release_id: first.releaseId,
    });
    expect(world.operations[1]?.parent_release_id).toBe(first.releaseId);
    expect(world.siteState.current_release_id).toBe(second.releaseId);
  });

  it('a purge that fails does not undo the publish: it is a warning', async () => {
    const world = smallWorld();
    const purgeCache = vi.fn(() => Promise.reject(new Error('no cache')));
    const outcome = published(await publish({ ...world.publishDeps, purgeCache }, REQUEST));
    expect(outcome.warnings).toEqual([
      { code: 'cache_purge_failed', message: 'The cache purge failed: no cache' },
    ]);
    expect(world.siteState.current_release_id).toBe(outcome.releaseId);
    expect(world.operations[0]?.status).toBe('succeeded');
  });
});

describe('two publishes from the same parent', () => {
  it('produce exactly one release: the second finds the pointer moved', async () => {
    const world = smallWorld();
    const purgeCache = vi.fn(() => Promise.resolve());
    const deps: PublishDeps = { ...world.publishDeps, purgeCache };
    // Another tab publishes between this publish's build and its pointer move.
    let rival: PublishOutcome | undefined;
    const slow: PublishDeps = {
      ...deps,
      siteState: {
        ...deps.siteState,
        advance: async (...args) => {
          rival ??= await publish(deps, { notes: 'Other tab' });
          return deps.siteState.advance(...args);
        },
      },
    };
    const loser = failed(await publish(slow, REQUEST));
    const winner = published(rival ?? loser);

    expect(loser.reason).toBe('stale_parent');
    expect(publishedReleases(world)).toHaveLength(1);
    expect(world.releases).toHaveLength(2); // the loser's candidate stays, unreachable
    expect(world.siteState.current_release_id).toBe(winner.releaseId);
    const operation = world.operations.find((candidate) => candidate.id === loser.operationId);
    expect(operation).toMatchObject({ status: 'failed', failure_reason: 'stale_parent' });
    expect(operation?.report).toMatchObject({ currentReleaseId: winner.releaseId });
    expect(purgeCache).toHaveBeenCalledTimes(1); // only the winner purges
  });
});

describe('the stage timings in the operation report (M74)', () => {
  const STAGES = ['manifest', 'derive', 'check', 'compile', 'solve', 'write'];
  const timingsOf = (world: MemoryRelease) =>
    (world.operations[0]?.report as { timings: StageTimings }).timings;

  it('holds each stage and what was read, on a publish that went through', async () => {
    const world = smallWorld();
    published(await publish(world.publishDeps, REQUEST));
    const timings = timingsOf(world);
    expect(Object.keys(timings.stages)).toEqual(expect.arrayContaining(STAGES));
    expect(timings.requests).toBeGreaterThan(0);
    expect(timings.rows).toBeGreaterThan(0);
  });

  it('holds the stages the build reached when the data blocks it', async () => {
    const world = smallWorld();
    world.rule(id(21), beforeRule(BADR, HIJRA));
    expect(await publish(world.publishDeps, REQUEST)).toMatchObject({ status: 'blocked' });
    const stages = Object.keys(timingsOf(world).stages);
    expect(stages).toEqual(expect.arrayContaining(['manifest', 'check', 'compile', 'solve']));
    // Nothing was written, so there is no write stage.
    expect(stages).not.toContain('write');
  });

  it('holds the stages when the publish fails, and the write that failed is timed too', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const crashing: PublishDeps = {
      ...deps,
      repos: {
        ...deps.repos,
        results: { ...deps.repos.results, write: () => Promise.reject(new Error('reset')) },
      },
    };
    failed(await publish(crashing, REQUEST));
    expect(Object.keys(timingsOf(world).stages)).toEqual(expect.arrayContaining(STAGES));
  });

  it('records into the timer the caller passes, so its metric line holds the same numbers', async () => {
    const world = smallWorld();
    const timer = createStageTimer();
    published(await publish({ ...world.publishDeps, timer }, REQUEST));
    expect(Object.keys(timer.fields())).toEqual(
      expect.arrayContaining(['totalMs', 'manifestMs', 'solveMs', 'writeMs', 'advanceMs']),
    );
  });
});

describe('a limit is a resource failure, not a contradiction', () => {
  it('a group over the size limit fails the operation with resource_limit and the numbers', async () => {
    const world = smallWorld();
    const advance = vi.spyOn(world.publishDeps.siteState, 'advance');
    const deps: PublishDeps = {
      ...world.publishDeps,
      limits: { maxGroupPoints: 3, maxRuntimeMs: 60_000 },
    };
    const outcome = failed(await publish(deps, REQUEST));

    expect(outcome).toMatchObject({ reason: 'resource_limit' });
    expect(outcome.report).toMatchObject({ limit: 'group_points', max: 3 });
    expect((outcome.report as { value: number }).value).toBeGreaterThan(3);
    expect(world.operations[0]).toMatchObject({
      status: 'failed',
      failure_reason: 'resource_limit',
      report: outcome.report,
    });
    // Nothing is truncated or written: no result, no candidate, no pointer.
    expect(world.log).toEqual([]);
    expectUnreachable(world);
    expect(advance).not.toHaveBeenCalled();
  });

  it('a group exactly at the limit is accepted', async () => {
    const world = smallWorld();
    const probe = failed(
      await publish(
        { ...world.publishDeps, limits: { maxGroupPoints: 1, maxRuntimeMs: 60_000 } },
        REQUEST,
      ),
    );
    const largest = (probe.report as { value: number }).value;
    published(
      await publish(
        { ...world.publishDeps, limits: { maxGroupPoints: largest, maxRuntimeMs: 60_000 } },
        REQUEST,
      ),
    );
  });

  it('a publish that runs past its time limit fails with resource_limit and writes nothing', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const slow: PublishDeps = {
      ...deps,
      limits: { maxGroupPoints: 20_000, maxRuntimeMs: 1000 },
      repos: {
        ...deps.repos,
        entities: {
          ...deps.repos.entities,
          list: (options) => {
            world.clock.ms += 5000;
            return deps.repos.entities.list(options);
          },
        },
      },
    };
    const outcome = failed(await publish(slow, REQUEST));
    expect(outcome.reason).toBe('resource_limit');
    expect(outcome.report).toMatchObject({ limit: 'runtime_ms', value: 5000, max: 1000 });
    expect(world.operations[0]).toMatchObject({
      status: 'failed',
      failure_reason: 'resource_limit',
    });
    expect(world.log).toEqual([]);
    expectUnreachable(world);
  });

  it('time spent writing is checked before the pointer moves: the candidate stays unreachable', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const advance = vi.spyOn(deps.siteState, 'advance');
    const slow: PublishDeps = {
      ...deps,
      limits: { maxGroupPoints: 20_000, maxRuntimeMs: 1000 },
      repos: {
        ...deps.repos,
        releases: {
          ...deps.repos.releases,
          linkComponents: async (...args) => {
            await deps.repos.releases.linkComponents(...args);
            world.clock.ms += 5000;
          },
        },
      },
    };
    const outcome = failed(await publish(slow, REQUEST));
    expect(outcome.reason).toBe('resource_limit');
    expect(world.releases).toHaveLength(1); // written, but not published
    expectUnreachable(world);
    expect(advance).not.toHaveBeenCalled();
  });

  it('a real contradiction is blocked with its own reason, and the problems are in the report', async () => {
    const world = smallWorld();
    world.rule(id(21), beforeRule(BADR, HIJRA));
    const outcome = await publish(world.publishDeps, REQUEST);

    expect(outcome).toMatchObject({ status: 'blocked', reason: 'contradiction' });
    expect(world.operations[0]).toMatchObject({
      status: 'blocked',
      failure_reason: 'contradiction',
    });
    const problems = (world.operations[0]?.report as { problems: unknown[] }).problems;
    expect(problems).toHaveLength(1);
    expect(world.log).toEqual([]);
    expectUnreachable(world);
  });

  it('data that fails validation is blocked as validation', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    world.rule(id(21), beforeRule(HIJRA, id(12)));
    const outcome = await publish(world.publishDeps, REQUEST);

    expect(outcome).toMatchObject({ status: 'blocked', reason: 'validation' });
    expect(world.operations[0]).toMatchObject({ status: 'blocked', failure_reason: 'validation' });
    expectUnreachable(world);
  });
});

describe('a crash leaves the current release in place', () => {
  it('a write that throws fails the operation as a processing error, never as a contradiction', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const advance = vi.spyOn(deps.siteState, 'advance');
    const crashing: PublishDeps = {
      ...deps,
      repos: {
        ...deps.repos,
        results: {
          ...deps.repos.results,
          write: () => Promise.reject(new Error('connection reset')),
        },
      },
    };
    const outcome = failed(await publish(crashing, REQUEST));

    expect(outcome).toMatchObject({ reason: 'processing_error', message: 'connection reset' });
    expect(world.operations[0]).toMatchObject({
      status: 'failed',
      failure_reason: 'processing_error',
      report: { message: 'connection reset' },
    });
    expect(advance).not.toHaveBeenCalled();
    expectUnreachable(world);
  });

  it('a crash after the candidate is written leaves an unreachable candidate and the old release live', async () => {
    const world = smallWorld();
    const first = published(await publish(world.publishDeps, REQUEST));
    const deps = world.publishDeps;
    const crashing: PublishDeps = {
      ...deps,
      repos: {
        ...deps.repos,
        releases: {
          ...deps.repos.releases,
          addSearchDocuments: () => Promise.reject(new Error('timeout')),
        },
      },
    };
    const outcome = failed(await publish(crashing, { notes: null }));

    expect(outcome.reason).toBe('processing_error');
    expect(world.siteState.current_release_id).toBe(first.releaseId);
    expect(publishedReleases(world)).toHaveLength(1);
    const candidate = world.releases.find((release) => release.number === null);
    expect(candidate).toMatchObject({ published_at: null, parent_release_id: first.releaseId });
  });

  it('a failure of the pointer move itself is a processing error and the pointer stays', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const refused: PublishDeps = {
      ...deps,
      siteState: {
        ...deps.siteState,
        advance: () =>
          Promise.reject(
            new RepoError('forbidden', { table: 'site_state', operation: 'advance' }, 'not author'),
          ),
      },
    };
    const outcome = failed(await publish(refused, REQUEST));
    expect(outcome.reason).toBe('processing_error');
    expectUnreachable(world);
  });

  it('when the operation cannot be finished either, the original error is thrown', async () => {
    const world = smallWorld();
    const deps = world.publishDeps;
    const broken: PublishDeps = {
      ...deps,
      repos: {
        ...deps.repos,
        results: { ...deps.repos.results, write: () => Promise.reject(new Error('disk full')) },
      },
      operations: {
        ...deps.operations,
        finish: () => Promise.reject(new Error('database down')),
      },
    };
    await expect(publish(broken, REQUEST)).rejects.toThrow('disk full');
    expectUnreachable(world);
  });

  it('does not purge the cache when nothing was published', async () => {
    const world = smallWorld();
    world.rule(id(21), beforeRule(BADR, HIJRA));
    const purgeCache = vi.fn(() => Promise.resolve());
    await publish({ ...world.publishDeps, purgeCache }, REQUEST);
    expect(purgeCache).not.toHaveBeenCalled();
  });
});
