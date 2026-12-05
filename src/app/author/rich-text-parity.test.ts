// @vitest-environment jsdom
import { Editor } from '@tiptap/core';
import type { JSONContent } from '@tiptap/core';
import { UndoRedo } from '@tiptap/extensions';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { previewHtml } from '@/client/components/rich-text-editor/text-summary';
import type { TextWorld } from '@/client/components/rich-text-editor/text-summary';
import { renderStored } from '@/server/public/rich-text';
import { ABU_BAKR, ALI, BADR, SOURCE, createScenario } from '@/server/public/testing/memory-public';
import type { Scenario } from '@/server/public/testing/memory-public';
import { honorificForms } from '@/shared/conventions';
import { behaviorsFor, deriveRichText, extensionsFor, fieldOfEditorDoc } from '@/shared/editor';
import type { RichTextField } from '@/shared/editor';
import type { SimilarEntityCandidate } from '@/shared/model';

/**
 * Plan 7.10: the editor's preview and the public page use the one renderer. This writes a text
 * the way an author does, with the editor, and renders it both ways: with the draft's names for
 * the preview, and with the release's for a reader. Only where the links go may differ.
 */

const person = (id: string, displayName: string): SimilarEntityCandidate => ({
  id,
  entityType: 'person',
  readiness: 'ready',
  displayName,
  aliases: [],
  names: { version: 1, english: displayName },
  summary: null,
  honorificKey: null,
  imageryPolicy: 'default',
});

const world: TextWorld = {
  people: [person(ALI, 'Ali'), person(ABU_BAKR, 'Abu Bakr')],
  events: [
    {
      id: BADR,
      title: 'The Battle of Badr',
      titleAr: null,
      kind: 'momentary',
      displayClass: 'event',
      readiness: 'ready',
      lifespanOf: null,
      participantIds: [],
    },
  ],
  sources: [{ id: SOURCE, title: 'Sira' }],
};

const options = { honorifics: honorificForms, honorificOf: () => null, mentionIndex: () => null };

let scenario: Scenario;
let editor: Editor | undefined;
beforeAll(async () => {
  scenario = await createScenario();
});
afterEach(() => {
  editor?.destroy();
  editor = undefined;
});

/** Where a link goes is the one thing the two may differ in. */
const withoutLinks = (html: string): string => html.replace(/href="[^"]*"/gu, 'href=""');

async function bothWays(field: RichTextField, content: JSONContent[]) {
  editor = new Editor({
    extensions: [...extensionsFor(field), ...behaviorsFor(field, options), UndoRedo],
    content: { type: 'doc', content: [{ type: 'paragraph' }] },
  });
  editor.commands.setContent(content);
  const written = fieldOfEditorDoc(field, editor.getJSON());
  if (!written?.ok) {
    throw new Error('the editor wrote a text that cannot be saved');
  }
  const { doc, schemaVersion } = written.value;
  const derived = deriveRichText(doc, {
    entities: Object.fromEntries(
      world.people.map((entity) => [
        entity.id,
        { transliteration: entity.displayName, aliases: [] },
      ]),
    ),
    honorifics: Object.fromEntries(
      Object.entries(honorificForms).map(([key, forms]) => [key, { english: forms.english }]),
    ),
  });
  const [stored] = await renderStored(scenario.deps, scenario.release, [
    { field, doc, schemaVersion, refs: { ...derived.refs } },
  ]);
  return { preview: previewHtml(doc, world), stored };
}

describe('what the editor writes, rendered as the author sees it and as a reader does', () => {
  it('is the same for a story with headings, lists, mentions, honorifics, links and citations', async () => {
    const { preview, stored } = await bothWays('story', [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The day' }] },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First light' }] }],
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'entityMention', attrs: { entityId: ALI } },
          { type: 'text', text: ' and ' },
          { type: 'entityMention', attrs: { entityId: ABU_BAKR } },
          { type: 'honorific', attrs: { key: 'companion' } },
          { type: 'text', text: ' stood at ' },
          { type: 'text', text: 'Badr', marks: [{ type: 'eventRef', attrs: { eventId: BADR } }] },
          { type: 'text', text: ' and said ' },
          { type: 'text', text: 'bold', marks: [{ type: 'bold' }] },
          { type: 'citation', attrs: { sourceId: SOURCE, locator: 'p. 14' } },
        ],
      },
    ]);
    expect(stored).not.toBeNull();
    expect(withoutLinks(preview)).toBe(withoutLinks(stored ?? ''));
    expect(preview).toContain('<h2');
    expect(preview).toContain('<ul>');
    expect(preview).toContain('Abu Bakr');
  });

  it('is the same for a text with Arabic inside English, and a quotation', async () => {
    const { preview, stored } = await bothWays('story', [
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'He recited الحمد لله رب العالمين before the battle.' }],
      },
      {
        type: 'quotation',
        attrs: {
          translation: 'Victory is near.',
          original: 'نصر من الله',
          reference: { text: 'Qur’an 61:13' },
        },
      },
    ]);
    expect(withoutLinks(preview)).toBe(withoutLinks(stored ?? ''));
    expect(preview).toContain('rich-arabic');
  });

  it('is the same for a narrative', async () => {
    const { preview, stored } = await bothWays('account', [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'I held the line with ' },
          { type: 'entityMention', attrs: { entityId: ALI } },
        ],
      },
    ]);
    expect(withoutLinks(preview)).toBe(withoutLinks(stored ?? ''));
  });
});
