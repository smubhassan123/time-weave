import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { checkWorkspace } from '@/server/release';
import { publish } from '@/server/release/publish';

import { createImportWorld, importRequest, sequentialIds } from './testing/import-world';

import { importFrom } from './index';

const STARTER = readFileSync(
  new URL('../../../../data/starter-dataset.json', import.meta.url),
  'utf8',
);

/**
 * Phase 3's exit gate (plan 11.8): the starter dataset can be imported, checked, and published.
 */
describe('the starter dataset', () => {
  it('imports as drafts, and the workspace check finds it consistent', async () => {
    const { repos, workspace } = createImportWorld();
    const response = await importFrom(
      repos,
      importRequest('starter-dataset.json', 'json', STARTER),
      sequentialIds(),
    );

    expect(response.errors).toEqual([]);
    expect(response).toMatchObject({
      status: 'imported',
      added: { person: 11, polity: 4, group: 3, event: 18, passage: 3, source: 2 },
      flagged: [],
    });
    expect(workspace.applied).toHaveLength(1);
    expect(await checkWorkspace(repos)).toMatchObject({
      status: 'consistent',
      problems: [],
      contradictions: [],
    });
    // Everything is a draft until the author marks it ready.
    expect(workspace.rows('entities').every((row) => row.readiness === 'draft')).toBe(true);
    expect(workspace.rows('passages')).toHaveLength(3);
    expect(workspace.rows('passages').every((row) => row.readiness === 'draft')).toBe(true);
    expect(workspace.rows('passage_links')).toHaveLength(3);
  });

  it('imports unchanged a second time', async () => {
    const { repos, workspace } = createImportWorld();
    await importFrom(
      repos,
      importRequest('starter-dataset.json', 'json', STARTER),
      sequentialIds(),
    );
    const again = await importFrom(
      repos,
      importRequest('starter-dataset.json', 'json', STARTER),
      sequentialIds(),
    );
    expect(again.status).toBe('unchanged');
    expect(workspace.applied).toHaveLength(1);
  });

  it('is consistent and publishes once the author has marked it ready', async () => {
    const { repos, world } = createImportWorld();
    await importFrom(
      repos,
      importRequest('starter-dataset.json', 'json', STARTER),
      sequentialIds(),
    );
    // A check and a publish take only what is ready, so the author marks everything ready first.
    for (const entity of world.tables.entities ?? []) {
      world.update('entities', String(entity.id), { readiness: 'ready' });
    }
    for (const event of world.tables.events ?? []) {
      world.update('events', String(event.id), { readiness: 'ready' });
    }

    expect(await checkWorkspace(repos)).toEqual({
      status: 'consistent',
      problems: [],
      contradictions: [],
      pendingRuleIds: [],
    });
    const outcome = await publish(world.publishDeps, { notes: 'The starter dataset' });
    expect(outcome).toMatchObject({ status: 'published', number: 1 });
    const release = world.releases.at(-1);
    const pinned = world.items.filter((item) => item.release_id === release?.id);
    expect(pinned.filter((item) => item.item_type === 'entity')).toHaveLength(18);
    expect(pinned.filter((item) => item.item_type === 'participation')).toHaveLength(43);
  });

  it('shows a wrong date as a contradiction, not as a refusal', async () => {
    const { repos, world } = createImportWorld();
    const dataset = JSON.parse(STARTER) as {
      rules: { rule: { x: { eventId?: string }; date?: unknown } }[];
    };
    const badr = dataset.rules.find((entry) => entry.rule.x.eventId === 'badr');
    if (badr === undefined) {
      throw new Error('the dataset has no date for Badr');
    }
    badr.rule.date = { calendar: 'hijri', year: 20 };
    const response = await importFrom(
      repos,
      importRequest('starter-dataset.json', 'json', JSON.stringify(dataset)),
      sequentialIds(),
    );
    expect(response.status).toBe('imported');
    for (const table of ['entities', 'events'] as const) {
      for (const row of world.tables[table] ?? []) {
        world.update(table, String(row.id), { readiness: 'ready' });
      }
    }
    expect((await checkWorkspace(repos)).status).toBe('contradiction');
  });
});
