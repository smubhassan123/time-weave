import { describe, expect, it } from 'vitest';

import {
  beforeRule,
  entityVersion,
  eventVersion,
  id,
  passageVersion,
} from '../workspace/testing/builders';

import type { ReleaseRepos } from './deps';
import { readManifest } from './manifest';
import { planRelease } from './plan';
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

describe('reading the manifest with drafts', () => {
  const [DRAFT_EVENT, DRAFT_PERSON, DRAFT_LIFE, DRAFT_PATH, ARCHIVED] = [
    id(30),
    id(31),
    id(32),
    id(33),
    id(34),
  ] as const;

  /** A world with a ready core and, beside it, drafts and an archived event. */
  function worldWithDrafts() {
    const world = smallWorld();
    world.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'A draft event'), { readiness: 'draft' });
    world.event(ARCHIVED, eventVersion(ARCHIVED, 'An archived event'), {
      readiness: 'draft',
      archived: true,
    });
    world.entity(DRAFT_PERSON, DRAFT_LIFE, {
      version: entityVersion(DRAFT_PERSON, 'A draft person'),
      readiness: 'draft',
    });
    world.rule(id(21), beforeRule(DRAFT_EVENT, BADR));
    world.participation(id(40), {
      entityId: ALI,
      eventId: DRAFT_EVENT,
      roleKey: 'participant',
      roleLabel: null,
      headline: null,
      narrative: null,
      editorialOrder: 0,
      impliedRulesEnabled: true,
    });
    world.path(DRAFT_PATH, [{ eventId: HIJRA }], { readiness: 'draft' });
    world.comparison(id(41), [ALI], { readiness: 'draft' });
    world.passage(id(42), passageVersion(), [], { readiness: 'draft' });
    return world;
  }

  const ids = (entries: readonly { readonly row: { readonly id: string } }[]) =>
    entries.map((entry) => entry.row.id);

  it('leaves drafts out by default, with what depends on them', async () => {
    const manifest = await readManifest(worldWithDrafts().deps.repos);
    expect(ids(manifest.events)).not.toContain(DRAFT_EVENT);
    expect(ids(manifest.entities)).toEqual([ALI]);
    expect(manifest.participations.map(({ row }) => row.id)).not.toContain(id(40));
    expect(manifest.rules.map(({ row }) => row.id)).not.toContain(id(21));
    expect(manifest.readingPaths).toHaveLength(0);
    expect(manifest.comparisons).toHaveLength(0);
    expect(manifest.passages).toHaveLength(0);
  });

  it('holds drafts, their participations and their rules when asked, but never an archived one', async () => {
    const manifest = await readManifest(worldWithDrafts().deps.repos, { includeDrafts: true });
    expect(ids(manifest.events)).toEqual(
      expect.arrayContaining([HIJRA, BADR, DRAFT_EVENT, DRAFT_LIFE]),
    );
    expect(ids(manifest.events)).not.toContain(ARCHIVED);
    expect(ids(manifest.entities)).toEqual([ALI, DRAFT_PERSON]);
    expect(manifest.participations.map(({ row }) => row.id)).toContain(id(40));
    expect(manifest.rules.map(({ row }) => row.id)).toContain(id(21));
    expect(ids(manifest.readingPaths)).toEqual([DRAFT_PATH]);
    expect(manifest.comparisons).toHaveLength(1);
    expect(manifest.passages).toHaveLength(1);
  });

  it('plans with drafts only when asked, so a publish and the check stay as they were', async () => {
    const { repos } = worldWithDrafts().deps;
    const published = await planRelease(repos);
    const preview = await planRelease(repos, undefined, { includeDrafts: true });
    expect(published.manifest.events.map(({ row }) => row.id)).not.toContain(DRAFT_EVENT);
    expect(preview.manifest.events.map(({ row }) => row.id)).toContain(DRAFT_EVENT);
  });
});
