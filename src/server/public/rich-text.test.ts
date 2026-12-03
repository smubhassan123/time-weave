import { beforeAll, describe, expect, it } from 'vitest';

import { accountOf, storyOf, textNode } from '@/server/workspace/testing/builders';
import type { Json } from '@/shared/types';

import { renderStored } from './rich-text';
import { ALI, createScenario } from './testing/memory-public';
import type { Scenario } from './testing/memory-public';

let scenario: Scenario;
beforeAll(async () => {
  scenario = await createScenario();
});

const refs = (entities: string[]): Json => ({ entities, events: [], sources: [], assets: [] });

describe('stored rich text', () => {
  it('is server-rendered HTML, with an empty field left null', async () => {
    const story = storyOf(textNode('Hello'));
    const html = await renderStored(scenario.deps, scenario.release, [
      {
        field: 'story',
        doc: story.doc,
        schemaVersion: story.schemaVersion,
        refs: refs([]),
      },
      { field: 'story', doc: null, schemaVersion: null, refs: null },
    ]);
    expect(html).toEqual(['<p dir="auto">Hello</p>', null]);
  });

  it('is rendered the same however many times it is read', async () => {
    const account = accountOf(textNode('Same'));
    const field = {
      field: 'account' as const,
      doc: account.doc as Json,
      schemaVersion: account.schemaVersion,
      refs: refs([]),
    };
    const [first, second] = await Promise.all([
      renderStored(scenario.deps, scenario.release, [field]),
      renderStored(scenario.deps, scenario.release, [field]),
    ]);
    expect(first).toEqual(second);
  });

  it('refuses a document that no longer parses, as a server error', async () => {
    await expect(
      renderStored(scenario.deps, scenario.release, [
        { field: 'story', doc: { type: 'nonsense' }, schemaVersion: 1, refs: refs([ALI]) },
      ]),
    ).rejects.toBeInstanceOf(RangeError);
  });
});
