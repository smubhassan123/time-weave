import { describe, expect, it } from 'vitest';

import { storyFieldSchema } from '@/shared/model';
import type { EntityVersion } from '@/shared/model';

import { entityVersion, eventVersion, id } from '../workspace/testing/builders';

import { buildRelease } from './build';
import { createMemoryRelease } from './testing/memory-release';
import type { MemoryRelease } from './testing/memory-release';
import type { BuildOutcome } from './types';

/**
 * Plan 14.1: "Figurative image attached for a prophet" and "Figurative image of a prophet placed
 * inside an event body, not in event_assets" both block publishing, exactly alike (plan 11.7,
 * 13.1). `photograph_of_person` is the one figurative classification.
 */

const REQUEST = { parentReleaseId: null, notes: null };
const [PROPHET, PROPHET_LIFE, COMPANION, COMPANION_LIFE] = [id(1), id(2), id(3), id(4)] as const;
const [BADR, ASSET, PDF] = [id(10), id(41), id(42)] as const;

const entity = (entityId: string, name: string, patch: Partial<EntityVersion>): EntityVersion => ({
  ...entityVersion(entityId, name),
  ...patch,
});

const participant = (entityId: string, eventId: string) => ({
  entityId,
  eventId,
  roleKey: 'participant',
  roleLabel: null,
  headline: null,
  narrative: null,
  editorialOrder: 0,
  impliedRulesEnabled: true,
});

/** An event that the Prophet and a companion both took part in. */
function world(options: { companion?: Partial<EntityVersion> } = {}): MemoryRelease {
  const memory = createMemoryRelease();
  memory.entity(PROPHET, PROPHET_LIFE, {
    version: entity(PROPHET, 'The Prophet', { honorificKey: 'the-prophet' }),
  });
  memory.entity(COMPANION, COMPANION_LIFE, {
    version: entity(COMPANION, 'Abu Bakr', { honorificKey: 'companion', ...options.companion }),
  });
  memory.event(BADR, eventVersion(BADR, 'The Battle of Badr'));
  memory.participation('p-prophet', participant(PROPHET, BADR));
  memory.participation('p-companion', participant(COMPANION, BADR));
  memory.asset(ASSET);
  return memory;
}

const image = (classification: string) =>
  storyFieldSchema.parse({
    schemaVersion: 1,
    doc: {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: { assetId: ASSET, width: 'column', caption: 'A portrait', classification },
        },
      ],
    },
  });

function problems(outcome: BuildOutcome) {
  if (outcome.status !== 'blocked' || outcome.reason !== 'validation') {
    throw new Error(`expected a validation block, got ${outcome.status}`);
  }
  return outcome.problems;
}

describe('the imagery policy at publish (plan 11.7)', () => {
  it('blocks a figurative image attached to an event a prophet took part in', async () => {
    const memory = world();
    memory.eventAsset(BADR, ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    expect(problems(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'imagery_policy',
        item: { type: 'event', id: BADR },
        refers: { type: 'asset', id: ASSET },
        message: expect.stringContaining('The Prophet') as string,
      }),
    ]);
    expect(memory.releases).toEqual([]);
  });

  it('blocks the same image placed inside the event body, not in event_assets, exactly alike', async () => {
    const attached = world();
    attached.eventAsset(BADR, ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    const placed = world();
    placed.revise('event_versions', BADR, {
      body: image('photograph_of_person').doc,
      body_schema_version: 1,
    });

    const [byAttachment] = problems(await buildRelease(attached.deps, REQUEST));
    const [byBody] = problems(await buildRelease(placed.deps, REQUEST));
    expect(byBody).toMatchObject({
      code: byAttachment?.code,
      item: byAttachment?.item,
      refers: byAttachment?.refers,
    });
  });

  it('blocks a figurative image in the About of the prophet themself', async () => {
    const memory = world();
    memory.revise('entity_versions', PROPHET, {
      about: image('photograph_of_person').doc,
      about_schema_version: 1,
    });
    expect(problems(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'imagery_policy', item: { type: 'entity', id: PROPHET } }),
    ]);
  });

  it('never lets a prophet have one, even when the stored policy says allowed', async () => {
    const memory = world();
    memory.revise('entity_versions', PROPHET, { imagery_policy: 'allowed' });
    memory.eventAsset(BADR, ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    expect(problems(await buildRelease(memory.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'imagery_policy' }),
    ]);
  });

  it('allows the kinds that are always allowed', async () => {
    for (const classification of ['calligraphy', 'map', 'place', 'manuscript', 'object']) {
      const memory = world();
      memory.eventAsset(BADR, ASSET, { caption: 'What it shows', classification });
      memory.revise('event_versions', BADR, {
        body: image(classification).doc,
        body_schema_version: 1,
      });
      expect((await buildRelease(memory.deps, REQUEST)).status).toBe('built');
    }
  });

  it('blocks a figurative image for a person who has not been allowed it, and allows it once they are', async () => {
    const blocked = world();
    blocked.event(id(11), eventVersion(id(11), 'The migration'));
    blocked.participation('p2', participant(COMPANION, id(11)));
    blocked.eventAsset(id(11), ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    expect(problems(await buildRelease(blocked.deps, REQUEST))).toEqual([
      expect.objectContaining({
        code: 'imagery_policy',
        message: expect.stringContaining('Abu Bakr') as string,
      }),
    ]);

    const allowed = world({ companion: { imageryPolicy: 'allowed' } });
    allowed.event(id(11), eventVersion(id(11), 'The migration'));
    allowed.participation('p2', participant(COMPANION, id(11)));
    allowed.eventAsset(id(11), ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    expect((await buildRelease(allowed.deps, REQUEST)).status).toBe('built');
  });

  it('judges an event only by the entities that took part in it', async () => {
    const memory = world();
    memory.event(id(11), eventVersion(id(11), 'An event without the Prophet'));
    memory.participation('p2', participant(COMPANION, id(11)));
    memory.revise('entity_versions', COMPANION, { imagery_policy: 'allowed' });
    memory.eventAsset(id(11), ASSET, {
      caption: 'A portrait',
      classification: 'photograph_of_person',
    });
    expect((await buildRelease(memory.deps, REQUEST)).status).toBe('built');
  });

  it('does not ask a PDF for a classification, and blocks one that is not verified', async () => {
    const memory = world();
    memory.asset(PDF, 'verified', 'application/pdf');
    memory.eventAsset(BADR, PDF, { caption: null, classification: null });
    expect((await buildRelease(memory.deps, REQUEST)).status).toBe('built');

    const pending = world();
    pending.asset(PDF, 'pending', 'application/pdf');
    pending.eventAsset(BADR, PDF, { caption: null, classification: null });
    expect(problems(await buildRelease(pending.deps, REQUEST))).toEqual([
      expect.objectContaining({ code: 'asset_unavailable', item: { type: 'event', id: BADR } }),
    ]);
  });
});
