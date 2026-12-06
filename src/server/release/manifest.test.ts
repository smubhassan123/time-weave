import { describe, expect, it } from 'vitest';

import { beforeRule, entityVersion, eventVersion, id } from '../workspace/testing/builders';

import type { ReleaseRepos } from './deps';
import { readManifest } from './manifest';
import { createMemoryRelease } from './testing/memory-release';

const [ALI, ALI_LIFE] = [id(3), id(4)] as const;
const [HIJRA, BADR] = [id(10), id(11)] as const;

function smallWorld() {
  const world = createMemoryRelease();
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(id(20), beforeRule(HIJRA, BADR));
  return world;
}

/** The same repositories, each read taking a moment, with the most that were ever in flight. */
function slowRepos(repos: ReleaseRepos) {
  const seen = { inFlight: 0, most: 0 };
  const slow =
    (read: (...args: unknown[]) => Promise<unknown>) =>
    async (...args: unknown[]) => {
      seen.inFlight += 1;
      seen.most = Math.max(seen.most, seen.inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      try {
        return await read(...args);
      } finally {
        seen.inFlight -= 1;
      }
    };
  const wrapped = Object.fromEntries(
    Object.entries(repos).map(([name, repo]) => [
      name,
      Object.fromEntries(
        Object.entries(repo as Record<string, unknown>).map(([method, member]) => [
          method,
          typeof member === 'function'
            ? slow((...args) => (member as (...a: unknown[]) => Promise<unknown>).apply(repo, args))
            : member,
        ]),
      ),
    ]),
  );
  return { repos: wrapped as unknown as ReleaseRepos, seen };
}

describe('reading the manifest', () => {
  it('asks for the independent tables at once, and reads the same manifest', async () => {
    const world = smallWorld();
    const expected = await readManifest(world.deps.repos);
    const { repos, seen } = slowRepos(world.deps.repos);

    // `references` holds functions, which are never equal; what they answer is checked elsewhere.
    const read = await readManifest(repos);
    expect({ ...read, references: null }).toEqual({ ...expected, references: null });
    expect(read.references.label('event', HIJRA)).toBe(expected.references.label('event', HIJRA));
    expect(expected.events.map((event) => event.row.id)).toEqual(
      expect.arrayContaining([HIJRA, BADR]),
    );
    // Six tables of records, the passages, participations, rules, assets, links, and roles.
    expect(seen.most).toBeGreaterThanOrEqual(10);
  });
});
