import { describe, expect, it } from 'vitest';

import { releaseVerificationSchema } from '@/shared/model';
import type { ReleaseVerification } from '@/shared/model';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { publish } from './publish';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';
import { verifyRelease } from './verify';

const [ABU_BAKR, ABU_BAKR_LIFE, ALI, ALI_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, RULE, MAP] = [id(10), id(11), id(20), id(30)] as const;

/** A published release 1: two people, two events with one rule, and a map attached to the Hijra. */
async function publishedWorld(): Promise<MemoryRelease> {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(RULE, beforeRule(HIJRA, BADR));
  world.asset(MAP);
  world.eventAsset(HIJRA, MAP, { caption: 'The route', classification: 'map' });
  const outcome = await publish(world.publishDeps, { notes: 'First' });
  expect(outcome.status).toBe('published');
  return world;
}

const kinds = (verification: ReleaseVerification) =>
  verification.mismatches.map((mismatch) => mismatch.kind);

describe('the restore check', () => {
  it('reproduces a release that is whole', async () => {
    const world = await publishedWorld();
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(releaseVerificationSchema.parse(verification)).toEqual({
      release: 1,
      groups: 3,
      reproduced: true,
      mismatches: [],
      missingAssets: [],
    });
  });

  it('reads the release as it was pinned, not the workspace as it is now', async () => {
    const world = await publishedWorld();
    // The workspace moves on: a new revision of the Hijra, and a rule that was never published.
    world.revise('event_versions', HIJRA, { title: 'Renamed' });
    world.reviseRule(RULE, beforeRule(BADR, HIJRA));
    expect((await verifyRelease(world.verifyDeps, 1)).reproduced).toBe(true);
  });

  it('reports a stored window that was changed', async () => {
    const world = await publishedWorld();
    const written = [...world.written.values()].find((result) =>
      result.events.some((event) => event.event_id === BADR),
    );
    const index = written?.events.findIndex((event) => event.event_id === BADR) ?? -1;
    const badr = written?.events[index];
    if (written === undefined || badr === undefined) {
      throw new Error('no stored result for Badr');
    }
    written.events[index] = { ...badr, start_window: { ...badr.start_window, lower: '999999' } };
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(verification.reproduced).toBe(false);
    expect(kinds(verification)).toEqual(['bounds']);
    expect(verification.mismatches[0]?.message).toContain(BADR);
  });

  it('reports a stored input hash that was changed: the group has no result, and the release links one it does not match', async () => {
    const world = await publishedWorld();
    const result = world.tables.component_results?.[0];
    if (result === undefined) {
      throw new Error('no result');
    }
    result.input_hash = 'tampered';
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(verification.reproduced).toBe(false);
    expect(kinds(verification).sort()).toEqual(['result_missing', 'result_unexpected']);
  });

  it('reports a result the release no longer links', async () => {
    const world = await publishedWorld();
    world.tables.release_components = world.tables.release_components?.slice(1) ?? [];
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(kinds(verification)).toEqual(['result_unlinked']);
  });

  it('reports a graph that is gone from Storage, or that was changed', async () => {
    const world = await publishedWorld();
    const [first, second] = [...world.artifacts.keys()];
    if (first === undefined || second === undefined) {
      throw new Error('no graphs');
    }
    (world.artifacts as Map<string, unknown>).delete(first);
    (world.artifacts as Map<string, unknown>).set(second, { points: [], edges: [], potential: {} });
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(kinds(verification)).toEqual(['graph', 'graph']);
    expect(verification.mismatches.map((mismatch) => mismatch.message).join(' ')).toContain(
      'cannot be read from Storage',
    );
  });

  it('reports a file Storage lost, a file with no record, and one that was never verified', async () => {
    const world = await publishedWorld();
    world.storedFiles.delete(`assets/${MAP}`);
    expect((await verifyRelease(world.verifyDeps, 1)).missingAssets).toEqual([
      { assetId: MAP, reason: 'no_file' },
    ]);

    world.remove('assets', MAP);
    expect((await verifyRelease(world.verifyDeps, 1)).missingAssets).toEqual([
      { assetId: MAP, reason: 'no_record' },
    ]);

    const unverified = await publishedWorld();
    unverified.update('assets', MAP, { status: 'pending' });
    const verification = await verifyRelease(unverified.verifyDeps, 1);
    expect(verification.missingAssets).toEqual([{ assetId: MAP, reason: 'not_verified' }]);
    expect(verification.reproduced).toBe(false);
  });

  it('says the release was built by another engine when the versions differ', async () => {
    const world = await publishedWorld();
    world.update('releases', String(world.releases[0]?.id), { solver_version: '0' });
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(kinds(verification)[0]).toBe('engine_version');
    expect(verification.reproduced).toBe(false);
  });

  it('reports a pinned rule that no longer reads as a rule', async () => {
    const world = await publishedWorld();
    // A pinned rule that no longer reads as a rule.
    world.tables.timing_rule_versions = (world.tables.timing_rule_versions ?? []).map(
      (version) => ({
        ...version,
        definition: { not: 'a rule' },
      }),
    );
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(kinds(verification)).toContain('unreadable');
    expect(verification.reproduced).toBe(false);
  });

  it('reports a pinned event whose kind does not read, and does not throw', async () => {
    const world = await publishedWorld();
    world.tables.event_versions = (world.tables.event_versions ?? []).map((version) =>
      version.event_id === HIJRA ? { ...version, kind: 'bogus' } : version,
    );
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(verification.reproduced).toBe(false);
    expect(verification.mismatches[0]).toMatchObject({ kind: 'unreadable' });
    expect(verification.mismatches[0]?.message).toContain('bogus');
  });

  it('reports a pinned input the engine refuses', async () => {
    const world = await publishedWorld();
    // An entity whose lifespan event is not pinned: the compiler cannot place it.
    world.tables.release_items = (world.tables.release_items ?? []).filter(
      (item) => item.item_id !== ABU_BAKR_LIFE,
    );
    const verification = await verifyRelease(world.verifyDeps, 1);
    expect(verification.reproduced).toBe(false);
    expect(kinds(verification)).toContain('engine');
  });

  it('does not check a release that does not exist', async () => {
    const world = await publishedWorld();
    await expect(verifyRelease(world.verifyDeps, 7)).rejects.toThrow('no published release 7');
  });
});
