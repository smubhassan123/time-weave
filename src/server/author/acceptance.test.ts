import { describe, expect, it } from 'vitest';

import { publish } from '@/server/release/publish';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import { seedScenario } from '@/server/release/testing/seed-scenario';
import { fixtures } from '@/shared/fixtures';

import { loadOverviewFrom } from './overview';
import { authorRepositories } from './testing/author-repositories';

/**
 * M29's acceptance: "The author can resolve a seeded contradiction and publish". The seeded
 * contradiction is the Badr fixture's own (`afterEdit`): a rule that places the opening single
 * combats before the battle, outside it.
 */
describe('resolving a seeded contradiction and publishing', () => {
  const badr = fixtures.find((candidate) => candidate.id === 'worked-badr');
  if (badr?.afterEdit === undefined) {
    throw new Error('the Badr fixture has no contradicting edit');
  }
  const addRules = badr.afterEdit.addRules ?? [];
  const [clashing] = addRules;
  if (clashing === undefined) {
    throw new Error('the Badr edit adds no rule');
  }

  it('shows the clash with its rules, stops the publish, and goes through once the rule is removed', async () => {
    const world = createMemoryRelease();
    seedScenario(world, badr.input);
    for (const rule of addRules) {
      world.rule(rule.id, rule.rule);
    }
    const repos = authorRepositories(world);

    // Saved regardless, but the screen shows one clash, linked to the rules in it.
    const before = await loadOverviewFrom(repos);
    expect(before.check.status).toBe('contradiction');
    const clash = before.attention.find((item) => item.kind === 'clash');
    expect(before.attention.filter((item) => item.kind === 'clash')).toHaveLength(1);
    expect(clash?.target).not.toBeNull();
    expect(clash?.rules.length).toBeGreaterThanOrEqual(3);
    // The built-in rule of the chain (an event that lasts a while starts before it ends) is in words.
    expect(clash?.rules.map((rule) => rule.text)).toContainEqual(
      expect.stringContaining('lasts a while') as string,
    );
    expect(clash?.rules.every((rule) => rule.target !== null)).toBe(true);

    // A publish stops with the contradiction, and nothing goes live.
    const blocked = await publish(world.publishDeps, { notes: null });
    expect(blocked).toMatchObject({ status: 'blocked', reason: 'contradiction' });
    expect(world.siteState.current_release_id).toBeNull();

    // The author removes the rule they added; the check is consistent and the publish goes through.
    world.remove('timing_rules', clashing.id);
    const after = await loadOverviewFrom(repos);
    expect(after.check.status).toBe('consistent');
    expect(after.attention.filter((item) => item.kind === 'clash')).toEqual([]);
    const outcome = await publish(world.publishDeps, { notes: 'Resolved' });
    expect(outcome).toMatchObject({ status: 'published', number: 1 });

    const published = await loadOverviewFrom(repos);
    expect(published.changes.since).toBe(1);
    expect(published.changes.items).toEqual([]);
    expect(published.releases.map((release) => release.notes)).toEqual(['Resolved']);
  });
});
