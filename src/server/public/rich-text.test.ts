import { beforeAll, describe, expect, it } from 'vitest';

import { accountOf, storyOf, textNode } from '@/server/workspace/testing/builders';
import { hrefs } from '@/shared/model';
import type { Json } from '@/shared/types';

import { renderStored } from './rich-text';
import { ALI, BADR, CAROL, HIJRA, PHASE, createScenario } from './testing/memory-public';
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

describe('an event link', () => {
  const linked = (eventId: string) => {
    const story = storyOf({
      type: 'text',
      text: 'a battle',
      marks: [{ type: 'eventRef', attrs: { eventId } }],
    });
    return {
      field: 'story' as const,
      doc: story.doc as Json,
      schemaVersion: story.schemaVersion,
      refs: { entities: [], events: [eventId], sources: [], assets: [] } as Json,
    };
  };
  const hrefOf = async (eventId: string, perspective?: string) => {
    const [html] = await renderStored(
      scenario.deps,
      scenario.release,
      [linked(eventId)],
      perspective,
    );
    return html;
  };

  it('keeps the perspective when that entity took part in the linked event', async () => {
    expect(await hrefOf(BADR, ALI)).toContain(`href="${hrefs.lifeReading(1, ALI, BADR)}"`);
  });

  it('is the neutral event when the entity did not take part in it', async () => {
    expect(await hrefOf(HIJRA, CAROL)).toContain(`href="${hrefs.event(1, HIJRA)}"`);
  });

  it('goes to the event read as the entity for a chapter it takes part in, which its reading does not list', async () => {
    // Ali takes part in his own phase, which is a chapter of his life and not an event of it.
    expect(await hrefOf(PHASE, ALI)).toContain(`href="${hrefs.event(1, PHASE, ALI)}"`);
    expect(hrefs.event(1, PHASE, ALI)).toBe(`/r/1/events/${PHASE}?as=${ALI}`);
  });

  it('is the neutral event when nobody is read as', async () => {
    expect(await hrefOf(BADR)).toContain(`href="${hrefs.event(1, BADR)}"`);
  });
});
