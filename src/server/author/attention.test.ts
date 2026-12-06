import { describe, expect, it } from 'vitest';

import { checkOfPlan } from '@/server/release';
import { planRelease } from '@/server/release/plan';
import { createMemoryRelease } from '@/server/release/testing/memory-release';
import type { MemoryRelease } from '@/server/release/testing/memory-release';
import { instant, endpointDateAt, pendingDate } from '@/server/release/testing/rules';
import { lookupEntryOfVersion } from '@/server/rich-text-lookup';
import { createMentionIndex } from '@/shared/editor';
import { attentionItemSchema } from '@/shared/model';
import type { AttentionItem } from '@/shared/model';

import {
  beforeRule,
  entityVersion,
  eventVersion,
  honorificNode,
  id,
  mentionNode,
  passageVersion,
  storyOf,
  textNode,
} from '../workspace/testing/builders';

import { attentionList } from './attention';

const [ALI, ALI_LIFE, ABU_BAKR, ABU_BAKR_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [HIJRA, BADR, DRAFT_EVENT, UHUD] = [id(10), id(11), id(12), id(13)] as const;

/** Two ready people and two ready events with one rule. */
function world(): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(ALI, ALI_LIFE, { version: entityVersion(ALI, 'Ali') });
  memory.entity(ABU_BAKR, ABU_BAKR_LIFE, { version: entityVersion(ABU_BAKR, 'Abu Bakr') });
  memory.event(HIJRA, eventVersion(HIJRA, 'The Hijra'));
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.rule(id(20), beforeRule(HIJRA, BADR));
  return memory;
}

/** The attention list of the world as the overview builds it. */
async function listOf(memory: MemoryRelease): Promise<AttentionItem[]> {
  const plan = await planRelease(memory.deps.repos);
  const entities = [
    { id: ALI, name: 'Ali', life: ALI_LIFE },
    { id: ABU_BAKR, name: 'Abu Bakr', life: ABU_BAKR_LIFE },
  ];
  const items = attentionList({
    check: checkOfPlan(plan),
    manifest: plan.manifest,
    lifespanOwners: new Map(entities.map((entity) => [entity.life, entity.id])),
    people: createMentionIndex(
      entities.map((entity) => ({
        id: entity.id,
        forms: lookupEntryOfVersion({
          display_name: entity.name,
          aliases: [],
          names: { version: 1, english: entity.name },
        }).aliases,
      })),
    ),
  });
  // Every row is what the overview's schema describes.
  expect(items.map((item) => attentionItemSchema.parse(item))).toEqual(items);
  return items;
}

describe('the attention list', () => {
  it('is empty for a workspace that can be published', async () => {
    expect(await listOf(world())).toEqual([]);
  });

  it('lists a clash with each rule in plain words and linked, built-in rules included', async () => {
    const memory = world();
    // The moment of the Hijra is dated at two different instants: its own built-in rule (a
    // moment starts and ends together) and both dates are in the conflict.
    memory.rule(id(21), endpointDateAt({ eventId: HIJRA, endpoint: 'start' }, instant('0')));
    memory.rule(id(22), endpointDateAt({ eventId: HIJRA, endpoint: 'end' }, instant('100')));
    const [clash, ...rest] = await listOf(memory);

    expect(rest).toEqual([]);
    expect(clash).toMatchObject({
      kind: 'clash',
      title: expect.stringContaining('The Hijra') as string,
      target: { type: 'event' },
    });
    const texts = clash?.rules.map((rule) => rule.text) ?? [];
    expect(texts).toEqual(
      expect.arrayContaining([
        expect.stringContaining('is a moment') as string,
        expect.stringContaining('“3 Rabi I 2 AH”') as string,
      ]),
    );
    for (const rule of clash?.rules ?? []) {
      expect(rule.target).toEqual({ type: 'event', id: HIJRA });
    }
  });

  it('sends a rule on a lifespan to the entity that owns it', async () => {
    const memory = world();
    memory.rule(id(21), endpointDateAt({ eventId: ALI_LIFE, endpoint: 'start' }, instant('0')));
    memory.rule(id(22), endpointDateAt({ eventId: ALI_LIFE, endpoint: 'start' }, instant('100')));
    const [clash] = await listOf(memory);
    expect(clash?.target).toEqual({ type: 'entity', id: ALI });
    expect(clash?.rules.map((rule) => rule.target)).toContainEqual({ type: 'entity', id: ALI });
  });

  it('lists a ready rule pointing at a draft event, linked to the draft', async () => {
    const memory = world();
    memory.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    memory.rule(id(24), beforeRule(HIJRA, DRAFT_EVENT));
    expect(await listOf(memory)).toEqual([
      {
        kind: 'draft_link',
        title: 'The Truce',
        detail: expect.stringContaining('is a draft') as string,
        target: { type: 'event', id: DRAFT_EVENT },
        rules: [],
      },
    ]);
  });

  it('links a problem in a featured comparison to its editor, by its title', async () => {
    const memory = world();
    memory.comparison(id(32), [ALI, id(99)]);
    expect(await listOf(memory)).toEqual([
      expect.objectContaining({
        kind: 'problem',
        title: 'Compared lives',
        target: { type: 'featured_comparison', id: id(32) },
      }),
    ]);
  });

  it('links a problem in a passage to its editor, by its reference (FU-193)', async () => {
    const memory = world();
    memory.passage(id(40), passageVersion(), [{ eventId: id(98), relation: 'revealed_during' }], {
      readiness: 'ready',
    });
    const rows = await listOf(memory);
    expect(rows).toEqual([
      expect.objectContaining({
        kind: 'problem',
        title: '33:9-10',
        target: { type: 'passage', id: id(40) },
      }),
    ]);
  });

  it('lists a mention of a draft person and a link to a draft event found in a text', async () => {
    const memory = world();
    memory.entity(id(5), id(6), {
      version: entityVersion(id(5), 'Salman'),
      readiness: 'draft',
    });
    memory.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    memory.revise('event_versions', HIJRA, {
      body: storyOf(textNode('With '), mentionNode(id(5))).doc,
      body_schema_version: 1,
    });
    const items = await listOf(memory);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'draft_mention',
      title: 'Salman',
      target: { type: 'entity', id: id(5) },
    });
  });

  it('lists an image with no caption or classification, linked to the item that holds it', async () => {
    const memory = world();
    memory.asset(id(30), 'verified');
    memory.eventAsset(HIJRA, id(30), { caption: null, classification: null });
    expect(await listOf(memory)).toEqual([
      expect.objectContaining({
        kind: 'image',
        title: 'The Hijra',
        target: { type: 'event', id: HIJRA },
      }) as AttentionItem,
    ]);
  });

  it('lists a pending date that does not block, with its own words, linked to its event', async () => {
    const memory = world();
    memory.rule(id(23), pendingDate({ eventId: BADR, endpoint: 'start' }));
    expect(await listOf(memory)).toEqual([
      {
        kind: 'pending',
        title: 'The Battle of Badr',
        detail: expect.stringContaining('“3 Rabi I 2 AH”') as string,
        target: { type: 'event', id: BADR },
        rules: [],
      },
    ]);
  });

  it('lists quiet findings in a text: a plain name, a typed honorific, and unresolved [[Name]] text', async () => {
    const memory = world();
    memory.revise('event_versions', HIJRA, {
      body: storyOf(
        textNode('Then Ali left, [[Salman]] stayed, and Abu Bakr (peace be upon him) went.'),
      ).doc,
      body_schema_version: 1,
    });
    const items = await listOf(memory);
    expect(items.map((item) => item.kind)).toEqual(['name_as_text', 'honorific', 'unresolved']);
    expect(items[0]?.detail).toContain('Ali');
    expect(items[2]?.detail).toContain('Salman');
    for (const item of items) {
      expect(item.title).toBe('The story of “The Hijra”');
      expect(item.target).toEqual({ type: 'event', id: HIJRA });
    }
  });

  it('leaves a mention and an honorific node alone: they are what the editor makes', async () => {
    const memory = world();
    memory.revise('event_versions', HIJRA, {
      body: storyOf(mentionNode(ALI), honorificNode('prophet'), textNode(' went.')).doc,
      body_schema_version: 1,
    });
    expect(await listOf(memory)).toEqual([]);
  });

  it('lists the problems of invalid data and no clash, since the engine does not run', async () => {
    const memory = world();
    memory.event(DRAFT_EVENT, eventVersion(DRAFT_EVENT, 'The Truce'), { readiness: 'draft' });
    memory.rule(id(24), beforeRule(HIJRA, DRAFT_EVENT));
    memory.rule(id(21), beforeRule(HIJRA, UHUD));
    expect((await listOf(memory)).map((item) => item.kind)).toEqual(['draft_link', 'problem']);
  });
});
