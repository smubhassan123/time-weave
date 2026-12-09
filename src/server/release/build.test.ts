import { describe, expect, it } from 'vitest';

import { NORMALIZER_VERSION } from '@/shared/calendar';
import { CONVENTIONS_VERSION } from '@/shared/conventions';
import { editedInput, fixtures } from '@/shared/fixtures';
import type { Fixture } from '@/shared/fixtures';
import { derivationSchema, storyFieldSchema } from '@/shared/model';
import { COMPILER_VERSION, SOLVER_VERSION } from '@/shared/timing';

import {
  accountOf,
  beforeRule,
  entityVersion,
  eventVersion,
  id,
  mentionNode,
  storyOf,
  textNode,
} from '../workspace/testing/builders';

import { buildRelease } from './build';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';
import { instant, occurrenceDateAt, pendingDate } from './testing/rules';
import { seedScenario } from './testing/seed-scenario';
import type { BuildOutcome } from './types';

const REQUEST = { parentReleaseId: null, notes: null };
const [SOURCE, ASSET] = [id(40), id(41)] as const;

function fixture(name: string): Fixture {
  const found = fixtures.find((candidate) => candidate.id === name);
  if (found === undefined) {
    throw new Error(`no fixture ${name}`);
  }
  return found;
}

/** The problems of a build that the author's data stopped at validation. */
function validationProblems(outcome: BuildOutcome) {
  if (outcome.status !== 'blocked' || outcome.reason !== 'validation') {
    throw new Error(`expected a validation block, got ${JSON.stringify(outcome).slice(0, 200)}`);
  }
  return outcome.problems;
}

function built(outcome: BuildOutcome) {
  if (outcome.status !== 'built') {
    throw new Error(`expected a built release, got ${JSON.stringify(outcome).slice(0, 400)}`);
  }
  return outcome;
}

// Two people and two events with one rule, the smallest release with something to check.
const [ABU_BAKR, ABU_BAKR_LIFE, ALI, ALI_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, RULE] = [id(10), id(11), id(20)] as const;

function smallWorld(): MemoryRelease {
  const world = createMemoryRelease();
  world.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  world.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  world.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  world.rule(RULE, beforeRule(HIJRA, BADR));
  return world;
}

describe('a release built from ready items', () => {
  it('writes a candidate that no reader can reach: no number, no publication time', async () => {
    const world = createMemoryRelease();
    seedScenario(world, fixture('worked-uhud').input);
    const outcome = built(
      await buildRelease(world.deps, { parentReleaseId: 'parent-1', notes: 'First' }),
    );

    expect(world.releases).toHaveLength(1);
    expect(world.releases[0]).toMatchObject({
      id: outcome.releaseId,
      number: null,
      published_at: null,
      parent_release_id: 'parent-1',
      notes: 'First',
      conventions_version: CONVENTIONS_VERSION,
      normalizer_version: NORMALIZER_VERSION,
      compiler_version: COMPILER_VERSION,
      solver_version: SOLVER_VERSION,
    });
    expect(world.releases[0]?.input_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('pins the current revision of every ready item, and every event is in one result', async () => {
    const world = createMemoryRelease();
    const { input } = fixture('worked-uhud');
    seedScenario(world, input);
    const outcome = built(await buildRelease(world.deps, REQUEST));

    const pinned = (type: string) =>
      world.items.filter((item) => item.item_type === type).map((item) => item.item_id);
    expect(pinned('entity')).toHaveLength(input.entities.length);
    expect(pinned('event')).toHaveLength(input.events.length);
    expect(pinned('participation')).toHaveLength(input.participations.length);
    expect(pinned('timing_rule')).toEqual(input.rules.map((rule) => rule.id).sort());
    expect(world.items.every((item) => item.release_id === outcome.releaseId)).toBe(true);
    expect(world.items.every((item) => item.revision === 1)).toBe(true);

    const resolved = [...world.written.values()].flatMap((result) => result.events);
    expect(resolved.map((event) => event.event_id).sort()).toEqual(
      input.events.map((event) => event.id).sort(),
    );
    expect(world.links.map((link) => link.component_result_id).sort()).toEqual(
      [...outcome.newResultIds, ...outcome.reusedResultIds].sort(),
    );
  });

  it('stores finite windows, bound kinds, and explanations that the schema accepts', async () => {
    const world = createMemoryRelease();
    seedScenario(world, fixture('worked-uhud').input);
    built(await buildRelease(world.deps, REQUEST));

    const { events, explanations } = [...world.written.values()].reduce(
      (all, result) => ({
        events: [...all.events, ...result.events],
        explanations: [...all.explanations, ...result.explanations],
      }),
      { events: [] as { start_bound_kind: string }[], explanations: [] as { chain: unknown }[] },
    );
    expect(events.some((event) => event.start_bound_kind === 'bounded')).toBe(true);
    expect(explanations.length).toBeGreaterThan(0);
    for (const explanation of explanations) {
      expect(derivationSchema.safeParse(explanation.chain).success).toBe(true);
    }
  });

  it('gives an ongoing entity an unbounded end, because its lifespan has no end point', async () => {
    const world = createMemoryRelease();
    world.entity(ABU_BAKR, ABU_BAKR_LIFE, {
      version: { ...entityVersion(ABU_BAKR, 'Quraysh'), isOngoing: true },
    });
    built(await buildRelease(world.deps, REQUEST));
    const [result] = [...world.written.values()];
    expect(result?.events).toEqual([
      expect.objectContaining({
        event_id: ABU_BAKR_LIFE,
        end_window: { lower: null, lowerInclusive: false, upper: null, upperInclusive: false },
        end_bound_kind: 'unbounded',
      }),
    ]);
  });

  it('writes in order: graphs and results first, then the candidate, its items and search copies, and the links last', async () => {
    const world = smallWorld();
    await buildRelease(world.deps, REQUEST);
    const kinds = world.log.map((entry) => entry.split(':')[0]);
    const lastResult = kinds.lastIndexOf('result');
    expect(
      kinds.slice(0, lastResult + 1).every((kind) => kind === 'artifact' || kind === 'result'),
    ).toBe(true);
    expect(kinds.slice(lastResult + 1)).toEqual(['release', 'items', 'search', 'link']);
  });

  it('writes the graph of a result before the result, under the hash and versions of its inputs', async () => {
    const world = smallWorld();
    await buildRelease(world.deps, REQUEST);
    for (const result of world.results) {
      expect(result.graph_artifact_key).toBe(
        `graphs/${result.input_hash}/${NORMALIZER_VERSION}-${COMPILER_VERSION}-${SOLVER_VERSION}.json`,
      );
      expect(world.artifacts.get(result.graph_artifact_key)).toMatchObject({
        points: expect.any(Array) as unknown,
        edges: expect.any(Array) as unknown,
        potential: expect.any(Object) as unknown,
      });
      expect(world.log.indexOf(`artifact:${result.graph_artifact_key}`)).toBeLessThan(
        world.log.indexOf(`result:${result.input_hash}`),
      );
    }
  });

  it('leaves a participation out, silently, when its event is a draft', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'Unfinished'), { readiness: 'draft' });
    world.participation('p1', {
      entityId: ABU_BAKR,
      eventId: id(12),
      roleKey: 'participant',
      roleLabel: null,
      headline: null,
      narrative: null,
      editorialOrder: 0,
      impliedRulesEnabled: true,
    });
    built(await buildRelease(world.deps, REQUEST));
    expect(world.items.some((item) => item.item_type === 'participation')).toBe(false);
    expect(world.items.some((item) => item.item_id === id(12))).toBe(false);
  });

  it('leaves a rule out, silently, when its event A is a draft', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'Unfinished'), { readiness: 'draft' });
    world.rule(id(21), beforeRule(id(12), BADR));
    built(await buildRelease(world.deps, REQUEST));
    expect(world.items.filter((item) => item.item_type === 'timing_rule')).toHaveLength(1);
  });

  it('lists a pending date as a warning, not a problem, and adds no bound', async () => {
    const world = smallWorld();
    world.rule(id(22), pendingDate({ eventId: BADR, endpoint: 'start' }));
    const outcome = built(await buildRelease(world.deps, REQUEST));
    expect(outcome.warnings).toEqual([
      expect.objectContaining({ code: 'normalization_pending', ruleId: id(22) }),
    ]);
  });

  it('pins the entity version that holds the avatar key, so the release carries it', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), {
      version: {
        ...entityVersion(id(5), 'Umar'),
        honorificKey: 'companion',
        avatarKey: 'star-caliph',
      },
    });
    const outcome = built(await buildRelease(world.deps, REQUEST));
    const pin = world.items.find((item) => item.item_type === 'entity' && item.item_id === id(5));
    expect(pin?.release_id).toBe(outcome.releaseId);
    expect(
      world.tables.entity_versions?.find(
        (row) => row.entity_id === id(5) && row.revision === pin?.revision,
      ),
    ).toMatchObject({ honorific_key: 'companion', avatar_key: 'star-caliph' });
    expect(outcome.warnings).toEqual([]);
  });

  it('warns, and still builds, when an avatar key is not one of its kind’s choices', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), {
      version: { ...entityVersion(id(5), 'Umar'), honorificKey: null, avatarKey: 'star-caliph' },
    });
    const outcome = built(await buildRelease(world.deps, REQUEST));
    expect(outcome.warnings).toEqual([
      {
        code: 'avatar_not_fitting',
        entityId: id(5),
        message:
          'Umar: avatar "star-caliph" is not one of the avatars of a person, so readers see the default',
      },
    ]);
    expect(world.items.some((item) => item.item_id === id(5))).toBe(true);
  });

  it('pins only the sources and places that items in the release refer to', async () => {
    const world = smallWorld();
    world.source('s-used', 'Ibn Hisham');
    world.source('s-unused', 'Unread');
    world.place('pl-used', 'Mecca');
    world.place('pl-unused', 'Elsewhere');
    world.revise('event_versions', HIJRA, { place_id: 'pl-used' });
    world.link('s-used', 'event', HIJRA, 2);
    built(await buildRelease(world.deps, REQUEST));
    expect(world.items.filter((item) => item.item_type === 'source').map((i) => i.item_id)).toEqual(
      ['s-used'],
    );
    expect(world.items.filter((item) => item.item_type === 'place').map((i) => i.item_id)).toEqual([
      'pl-used',
    ]);
  });
});

describe('references that stop a release', () => {
  it('a ready rule that points at a draft event blocks, with a message that names both', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    world.rule(id(21), beforeRule(HIJRA, id(12)));
    const problems = validationProblems(await buildRelease(world.deps, REQUEST));
    expect(problems).toEqual([
      {
        code: 'draft',
        item: { type: 'timing_rule', id: id(21) },
        refers: { type: 'event', id: id(12) },
        message: `Timing rule ${id(21)} refers to event “The Truce”, which is a draft (mark it ready, or remove the reference)`,
      },
    ]);
    expect(world.log).toEqual([]);
  });

  it('a rule that points at an archived event says so', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { archived: true });
    world.rule(id(21), beforeRule(HIJRA, id(12)));
    const problems = validationProblems(await buildRelease(world.deps, REQUEST));
    expect(problems).toEqual([
      expect.objectContaining({
        code: 'archived',
        message: expect.stringContaining('which is archived') as string,
      }),
    ]);
  });

  it('a ready body that mentions a draft entity blocks', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), { version: entityVersion(id(5), 'Umar'), readiness: 'draft' });
    world.revise('event_versions', HIJRA, {
      body: storyOf(textNode('Left with '), mentionNode(id(5))).doc,
      body_schema_version: 1,
    });
    const problems = validationProblems(await buildRelease(world.deps, REQUEST));
    expect(problems).toEqual([
      expect.objectContaining({
        code: 'draft',
        item: { type: 'event', id: HIJRA },
        refers: { type: 'entity', id: id(5) },
        message: expect.stringContaining(
          'The story of event “The Hijra” mentions entity “Umar”, which is a draft',
        ) as string,
      }),
    ]);
    expect(world.log).toEqual([]);
  });

  it('a mention of an entity that does not exist blocks as missing', async () => {
    const world = smallWorld();
    world.revise('event_versions', HIJRA, {
      body: storyOf(mentionNode(id(99))).doc,
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'missing', refers: { type: 'entity', id: id(99) } }),
    ]);
  });

  it('a mention of an archived duplicate points the author to the entity it leads to', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), {
      version: entityVersion(id(5), 'Abu Bakr (copy)'),
      archived: true,
    });
    world.update('entities', id(5), { redirect_to_entity_id: ABU_BAKR });
    world.revise('event_versions', HIJRA, {
      body: storyOf(mentionNode(id(5))).doc,
      body_schema_version: 1,
    });
    const [problem] = validationProblems(await buildRelease(world.deps, REQUEST));
    expect(problem).toMatchObject({ code: 'archived' });
    expect(problem?.message).toContain('use that instead');
    expect(problem?.message).toContain('entity “Abu Bakr”');
  });

  it('a link to a draft event inside a participation account blocks', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    world.participation('p1', {
      entityId: ABU_BAKR,
      eventId: HIJRA,
      roleKey: 'participant',
      roleLabel: null,
      headline: null,
      narrative: accountOf({
        type: 'text',
        text: 'before the truce',
        marks: [{ type: 'eventRef', attrs: { eventId: id(12) } }],
      }),
      editorialOrder: 0,
      impliedRulesEnabled: true,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'draft',
        item: { type: 'participation', id: 'p1' },
        refers: { type: 'event', id: id(12) },
      }),
    ]);
  });

  it('a citation of an archived source in the text blocks', async () => {
    const world = smallWorld();
    world.source(SOURCE, 'Ibn Hisham', { archived: true });
    world.revise('event_versions', HIJRA, {
      body: storyOf({ type: 'citation', attrs: { sourceId: SOURCE } }).doc,
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'archived', refers: { type: 'source', id: SOURCE } }),
    ]);
  });

  it('a step of a reading path at a draft event, and a comparison of a draft entity, block', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    world.entity(id(5), id(6), { version: entityVersion(id(5), 'Umar'), readiness: 'draft' });
    world.path('path-1', [{ eventId: HIJRA }, { eventId: id(12) }], { perspectiveEntityId: id(5) });
    world.comparison('cmp-1', [ABU_BAKR, id(5)]);
    const problems = validationProblems(await buildRelease(world.deps, REQUEST));
    // A message names the path and the comparison by their titles, as it does an entity.
    expect(problems.map((problem) => problem.message.split(' ').slice(0, 5).join(' '))).toEqual([
      'Reading path “A path” is',
      'Reading path “A path” has',
      'Featured comparison “Compared lives” compares',
    ]);
    expect(problems).toEqual([
      expect.objectContaining({
        item: { type: 'reading_path', id: 'path-1' },
        refers: { type: 'entity', id: id(5) },
        code: 'draft',
      }),
      expect.objectContaining({
        item: { type: 'reading_path', id: 'path-1' },
        refers: { type: 'event', id: id(12) },
        code: 'draft',
      }),
      expect.objectContaining({
        item: { type: 'featured_comparison', id: 'cmp-1' },
        refers: { type: 'entity', id: id(5) },
        code: 'draft',
      }),
    ]);
  });

  it('a draft path and a draft comparison are left out and block nothing', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), { version: entityVersion(id(5), 'Umar'), readiness: 'draft' });
    world.path('path-1', [{ eventId: HIJRA }], { readiness: 'draft', perspectiveEntityId: id(5) });
    world.comparison('cmp-1', [id(5)], { readiness: 'draft' });
    built(await buildRelease(world.deps, REQUEST));
    expect(world.items.some((item) => item.item_type === 'reading_path')).toBe(false);
  });

  it('lists every problem, not only the first', async () => {
    const world = smallWorld();
    world.event(id(12), eventVersion(id(12), 'The Truce'), { readiness: 'draft' });
    world.rule(id(21), beforeRule(HIJRA, id(12)));
    world.rule(id(22), beforeRule(BADR, id(12)));
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toHaveLength(2);
  });
});

describe('FU-25: lifespans, archived sources, and archived places', () => {
  it('blocks an entity whose lifespan event is not as ready as the entity', async () => {
    const world = smallWorld();
    world.update('events', ABU_BAKR_LIFE, { readiness: 'draft' });
    const problems = validationProblems(await buildRelease(world.deps, REQUEST));
    expect(problems).toEqual([
      {
        code: 'lifespan_readiness',
        item: { type: 'entity', id: ABU_BAKR },
        refers: { type: 'event', id: ABU_BAKR_LIFE },
        message:
          'Entity “Abu Bakr” is ready but its lifespan event “Life of Abu Bakr” is draft: they must be both ready or both draft',
      },
    ]);
  });

  it('blocks a draft entity whose lifespan event is ready too: they must match either way', async () => {
    const world = smallWorld();
    world.update('entities', ABU_BAKR, { readiness: 'draft' });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'lifespan_readiness' }),
    ]);
  });

  it('blocks an entity whose lifespan event is archived', async () => {
    const world = smallWorld();
    world.update('events', ABU_BAKR_LIFE, { archived_at: '2026-01-01T00:00:00.000Z' });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'entity', id: ABU_BAKR },
        refers: { type: 'event', id: ABU_BAKR_LIFE },
      }),
    ]);
  });

  it('lets a draft entity and its draft lifespan event stay out of the release', async () => {
    const world = smallWorld();
    world.entity(id(5), id(6), { version: entityVersion(id(5), 'Umar'), readiness: 'draft' });
    built(await buildRelease(world.deps, REQUEST));
    expect(world.items.some((item) => item.item_id === id(5) || item.item_id === id(6))).toBe(
      false,
    );
  });

  it('blocks a link to an archived source', async () => {
    const world = smallWorld();
    world.source(SOURCE, 'Ibn Hisham', { archived: true });
    world.link(SOURCE, 'timing_rule', RULE);
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'timing_rule', id: RULE },
        refers: { type: 'source', id: SOURCE },
      }),
    ]);
  });

  it('ignores a link of an older revision, which the release does not pin', async () => {
    const world = smallWorld();
    world.source(SOURCE, 'Ibn Hisham', { archived: true });
    world.link(SOURCE, 'event', HIJRA, 1);
    world.revise('event_versions', HIJRA, { title: 'The Hijra (revised)' });
    built(await buildRelease(world.deps, REQUEST));
  });

  it('blocks an event whose place is archived', async () => {
    const world = smallWorld();
    world.place('pl1', 'Mecca', { archived: true });
    world.revise('event_versions', HIJRA, { place_id: 'pl1' });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'archived',
        item: { type: 'event', id: HIJRA },
        refers: { type: 'place', id: 'pl1' },
      }),
    ]);
  });
});

describe('images (plan 7.10)', () => {
  const image = (attrs: Record<string, unknown>) =>
    storyFieldSchema.parse({
      schemaVersion: 1,
      doc: {
        type: 'doc',
        content: [{ type: 'image', attrs: { assetId: ASSET, width: 'column', ...attrs } }],
      },
    });

  it('blocks an image without a caption', async () => {
    const world = smallWorld();
    world.asset(ASSET);
    world.revise('event_versions', HIJRA, {
      body: image({ classification: 'map' }).doc,
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'image_incomplete',
        refers: { type: 'asset', id: ASSET },
        message: expect.stringContaining('no caption') as string,
      }),
    ]);
  });

  it('blocks an image without a classification', async () => {
    const world = smallWorld();
    world.asset(ASSET);
    world.revise('event_versions', HIJRA, {
      body: image({ caption: 'The route' }).doc,
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'image_incomplete',
        message: expect.stringContaining('no classification') as string,
      }),
    ]);
  });

  it('blocks an image whose file is not a verified upload', async () => {
    const world = smallWorld();
    world.asset(ASSET, 'pending');
    world.revise('event_versions', HIJRA, {
      body: image({ caption: 'The route', classification: 'map' }).doc,
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'asset_unavailable' }),
    ]);
  });

  it('accepts an image with a caption, a classification, and a verified file', async () => {
    const world = smallWorld();
    world.asset(ASSET);
    world.revise('event_versions', HIJRA, {
      body: image({ caption: 'The route', classification: 'map' }).doc,
      body_schema_version: 1,
    });
    built(await buildRelease(world.deps, REQUEST));
  });

  it('blocks an attachment of an event without a caption or a classification', async () => {
    const world = smallWorld();
    world.asset(ASSET);
    world.eventAsset(HIJRA, ASSET, { caption: ' ', classification: null });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'image_incomplete',
        item: { type: 'event', id: HIJRA },
        message: expect.stringContaining('no caption or classification') as string,
      }),
    ]);
  });
});

describe('what the compiler cannot use', () => {
  it('blocks a rule that dates the end of an ongoing lifespan', async () => {
    const world = createMemoryRelease();
    world.entity(ABU_BAKR, ABU_BAKR_LIFE, {
      version: { ...entityVersion(ABU_BAKR, 'Quraysh'), isOngoing: true },
    });
    world.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
    world.rule(RULE, beforeRule(ABU_BAKR_LIFE, HIJRA));
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'compile',
        item: { type: 'timing_rule', id: RULE },
        message: expect.stringContaining('which has none') as string,
      }),
    ]);
    expect(world.log).toEqual([]);
  });

  it('blocks a rule that does not read as a rule', async () => {
    const world = smallWorld();
    world.revise('timing_rule_versions', RULE, { definition: { strict: 'yes' } });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'invalid_data', item: { type: 'timing_rule', id: RULE } }),
    ]);
  });

  it('blocks a text that does not read as a document of its field', async () => {
    const world = smallWorld();
    world.revise('event_versions', HIJRA, {
      body: { type: 'doc', content: [] },
      body_schema_version: 1,
    });
    expect(validationProblems(await buildRelease(world.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'invalid_data', item: { type: 'event', id: HIJRA } }),
    ]);
  });
});

describe('contradictions and empty windows', () => {
  it('stops at a contradiction, names the rules as revisions, and writes nothing', async () => {
    const world = createMemoryRelease();
    const contradiction = fixture('strict-contradiction');
    seedScenario(world, contradiction.input);
    const outcome = await buildRelease(world.deps, REQUEST);
    if (outcome.status !== 'blocked' || outcome.reason !== 'contradiction') {
      throw new Error('expected a contradiction');
    }
    const [conflict] = outcome.problems;
    expect(outcome.problems).toHaveLength(1);
    expect(conflict?.rules.map((rule) => rule.id).sort()).toEqual(
      contradiction.input.rules.map((rule) => rule.id).sort(),
    );
    expect(conflict?.rules.every((rule) => rule.revision === 1)).toBe(true);
    expect(conflict?.chain.steps.length).toBeGreaterThan(0);
    expect(derivationSchema.safeParse(conflict?.chain).success).toBe(true);
    expect(conflict?.message).toContain('cannot all hold together');
    expect(world.log).toEqual([]);
    expect(world.artifacts.size).toBe(0);
    expect(world.releases).toEqual([]);
  });

  it('names a built-in rule in a conflict with no revision', async () => {
    const world = createMemoryRelease();
    seedScenario(world, fixture('floating-cycle').input);
    const outcome = await buildRelease(world.deps, REQUEST);
    if (outcome.status !== 'blocked' || outcome.reason !== 'contradiction') {
      throw new Error('expected a contradiction');
    }
    expect(outcome.problems[0]?.rules).toContainEqual({
      id: expect.stringMatching(/^builtin:momentary:/) as string,
      revision: null,
    });
  });

  it('stops when two dates leave an event no possible window', async () => {
    const world = smallWorld();
    world.rule(id(21), occurrenceDateAt(HIJRA, instant('0')));
    world.rule(id(22), occurrenceDateAt(HIJRA, instant('100')));
    const outcome = await buildRelease(world.deps, REQUEST);
    expect(outcome).toMatchObject({ status: 'blocked', reason: 'contradiction' });
    expect(world.log).toEqual([]);
  });

  it('blocks on a contradiction in one group even when other groups are fine, and writes none of them', async () => {
    const world = createMemoryRelease();
    seedScenario(world, fixture('strict-contradiction').input);
    world.event(id(500), eventVersion(id(500), 'Apart'));
    expect(await buildRelease(world.deps, REQUEST)).toMatchObject({ reason: 'contradiction' });
    expect(world.results).toEqual([]);
  });
});

describe('reusing component results', () => {
  it('a build with nothing changed reuses every result and writes only a new candidate', async () => {
    const world = createMemoryRelease();
    seedScenario(world, fixture('worked-uhud').input);
    const first = built(await buildRelease(world.deps, REQUEST));
    expect(first.reusedResultIds).toEqual([]);
    const second = built(
      await buildRelease(world.deps, { parentReleaseId: first.releaseId, notes: null }),
    );
    expect(second.newResultIds).toEqual([]);
    expect([...second.reusedResultIds].sort()).toEqual([...first.newResultIds].sort());
    expect(world.releases).toHaveLength(2);
    expect(world.results).toHaveLength(first.newResultIds.length);
    expect(world.releases[0]?.input_hash).toBe(world.releases[1]?.input_hash);
  });

  it('a narrative-only edit reuses every component result', async () => {
    const world = createMemoryRelease();
    const { participationIds } = seedScenario(world, fixture('worked-uhud').input);
    const first = built(await buildRelease(world.deps, REQUEST));
    const hashes = world.results.map((result) => result.input_hash).sort();

    const [someEvent] = fixture('worked-uhud').input.events;
    const [someEntity] = fixture('worked-uhud').input.entities;
    const [someRule] = fixture('worked-uhud').input.rules;
    if (someEvent === undefined || someEntity === undefined || someRule === undefined) {
      throw new Error('the fixture is empty');
    }
    world.revise('event_versions', someEvent.id, {
      title: 'A new title',
      title_ar: 'عنوان',
      summary: 'A summary',
      body: storyOf(textNode('A new body')).doc,
      body_schema_version: 1,
    });
    world.revise('entity_versions', someEntity.id, { display_name: 'A new name', aliases: ['x'] });
    world.revise('participation_versions', participationIds[0] ?? '', {
      headline: 'A new headline',
      narrative: accountOf(textNode('A new narrative')).doc,
      narrative_schema_version: 1,
    });
    // The same rule with other wording and another source: no bound changes.
    world.revise('timing_rule_versions', someRule.id, { original_text: 'reworded' });
    world.source(SOURCE, 'Ibn Hisham');
    world.link(SOURCE, 'event', someEvent.id, 2);

    const second = built(await buildRelease(world.deps, REQUEST));
    expect(second.newResultIds).toEqual([]);
    expect([...second.reusedResultIds].sort()).toEqual([...first.newResultIds].sort());
    expect(world.results.map((result) => result.input_hash).sort()).toEqual(hashes);
    // The new candidate still pins the new revisions.
    const pinnedEvent = world.items.find(
      (item) => item.release_id === second.releaseId && item.item_id === someEvent.id,
    );
    expect(pinnedEvent?.revision).toBe(2);
  });

  it('a change to a date solves its group again and leaves the others alone', async () => {
    const world = smallWorld();
    world.event(id(30), eventVersion(id(30), 'Apart'));
    world.rule(id(23), occurrenceDateAt(id(30), instant('10')));
    const first = built(await buildRelease(world.deps, REQUEST));
    world.reviseRule(id(23), occurrenceDateAt(id(30), instant('20')));
    const second = built(await buildRelease(world.deps, REQUEST));
    expect(second.newResultIds).toHaveLength(1);
    expect(second.reusedResultIds).toHaveLength(first.newResultIds.length - 1);
  });

  it('removing a bridge rule splits a group: two results instead of one', async () => {
    const removal = fixture('rule-removal');
    const world = createMemoryRelease();
    seedScenario(world, removal.input);
    const before = built(await buildRelease(world.deps, REQUEST));
    expect(before.newResultIds).toHaveLength(1);

    const [bridge] = removal.afterEdit?.removeRuleIds ?? [];
    expect(bridge).toBeDefined();
    world.update('timing_rules', bridge ?? '', { archived_at: '2026-01-02T00:00:00.000Z' });
    const after = built(await buildRelease(world.deps, REQUEST));
    expect(after.newResultIds).toHaveLength(2);
    expect(after.reusedResultIds).toEqual([]);

    // Each of the two covers the events the edited scenario groups together.
    const groups = editedInput(removal);
    expect(groups?.rules.map((rule) => rule.id)).not.toContain(bridge);
    const covered = after.newResultIds.map((resultId) =>
      (world.written.get(resultId)?.events ?? []).map((event) => event.event_id).sort(),
    );
    expect(covered.map((events) => events.length).sort()).toEqual([2, 2]);
    expect(world.links.filter((link) => link.release_id === after.releaseId)).toHaveLength(2);
  });

  it('does not reuse a result solved with other versions', async () => {
    const world = smallWorld();
    built(await buildRelease(world.deps, REQUEST));
    for (const result of world.results) {
      Object.assign(result, { solver_version: 'older' });
    }
    expect(built(await buildRelease(world.deps, REQUEST)).reusedResultIds).toEqual([]);
  });
});

describe('search copies', () => {
  it('finds a text that mentions an entity under the name the release pins', async () => {
    const world = smallWorld();
    world.revise('event_versions', HIJRA, {
      body: storyOf(textNode('Left with '), mentionNode(ABU_BAKR)).doc,
      body_schema_version: 1,
    });
    const first = built(await buildRelease(world.deps, REQUEST));
    const bodyOf = (releaseId: string) =>
      world.searchDocuments.find(
        (document) => document.release_id === releaseId && document.target_id === HIJRA,
      )?.body_search;
    expect(bodyOf(first.releaseId)).toContain('abu bakr');
    expect(bodyOf(first.releaseId)).not.toContain('siddiq');

    // The entity is renamed after the text was saved: the next release finds the text by it.
    world.revise('entity_versions', ABU_BAKR, { display_name: 'Abu Bakr', aliases: ['al-Ṣiddīq'] });
    const second = built(await buildRelease(world.deps, REQUEST));
    expect(bodyOf(second.releaseId)).toContain('al-siddiq');
    expect(
      world.searchDocuments.find(
        (document) => document.release_id === second.releaseId && document.target_id === ABU_BAKR,
      ),
    ).toMatchObject({
      target_type: 'entity',
      label: 'Abu Bakr',
      name_search: expect.stringContaining('al-siddiq') as string,
    });
  });

  it('writes a document for every entity, event, place, and reading path in the release', async () => {
    const world = smallWorld();
    world.place('pl1', 'Mecca');
    world.revise('event_versions', HIJRA, { place_id: 'pl1' });
    world.path('path-1', [{ eventId: HIJRA }], { title: 'The emigration' });
    const outcome = built(await buildRelease(world.deps, REQUEST));
    const documents = world.searchDocuments.filter(
      (document) => document.release_id === outcome.releaseId,
    );
    expect(documents.map((document) => document.target_type).sort()).toEqual([
      ...Array<string>(2).fill('entity'),
      ...Array<string>(4).fill('event'),
      'place',
      'reading_path',
    ]);
    expect(documents.find((document) => document.target_type === 'place')).toMatchObject({
      label: 'Mecca',
      name_search: 'mecca',
    });
  });
});
