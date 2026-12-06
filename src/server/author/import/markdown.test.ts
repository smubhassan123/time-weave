import { describe, expect, it } from 'vitest';

import { RICH_TEXT_SCHEMA_VERSION, accountFieldSchema, storyFieldSchema } from '@/shared/model';

import { markdownToAccount, markdownToStory } from './markdown';
import type { NameLookup, PassageLookup } from './markdown';

const ALI = '00000000-0000-4000-8000-0000000000a1';

/** ʿAlī names one entity; Abū Sufyān names two; anyone else names none. */
const lookup: NameLookup = (name) => {
  switch (name) {
    case 'ʿAlī':
      return { kind: 'one', entityId: ALI };
    case 'Abū Sufyān':
      return { kind: 'ambiguous' };
    default:
      return { kind: 'unknown' };
  }
};

const PASSAGE = '00000000-0000-4000-8000-0000000000b1';

/** "Qur'an 33:10" names one passage; any other reference names none. */
const passages: PassageLookup = (reference) => (reference === "Qur'an 33:10" ? PASSAGE : undefined);

const story = (markdown: string) => {
  const converted = markdownToStory(markdown, lookup, passages);
  // Whatever is made is a story the model accepts.
  expect(converted.value === null || storyFieldSchema.safeParse(converted.value).success).toBe(
    true,
  );
  return converted;
};
const account = (markdown: string) => {
  const converted = markdownToAccount(markdown, lookup, passages);
  expect(converted.value === null || accountFieldSchema.safeParse(converted.value).success).toBe(
    true,
  );
  return converted;
};

const text = (value: string, marks?: ('bold' | 'italic')[]) => ({
  type: 'text',
  text: value,
  ...(marks === undefined ? {} : { marks: marks.map((type) => ({ type })) }),
});
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });

describe('Markdown to a story', () => {
  it('reads headings, paragraphs, bold, and italic', () => {
    const { value } = story(
      '## The road\n\nHe left **at night**, *quietly*, and ***fast***.\n\n### After',
    );
    expect(value).toEqual({
      schemaVersion: RICH_TEXT_SCHEMA_VERSION,
      doc: {
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [text('The road')] },
          paragraph(
            text('He left '),
            text('at night', ['bold']),
            text(', '),
            text('quietly', ['italic']),
            text(', and '),
            text('fast', ['bold', 'italic']),
            text('.'),
          ),
          { type: 'heading', attrs: { level: 3 }, content: [text('After')] },
        ],
      },
    });
  });

  it('reads bullet and numbered lists, and folds a nested list into its parent', () => {
    const { value } = story('- one\n  - inner\n- two\n\n1. first\n2. second');
    expect(value?.doc.content).toEqual([
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [paragraph(text('one'))] },
          { type: 'listItem', content: [paragraph(text('inner'))] },
          { type: 'listItem', content: [paragraph(text('two'))] },
        ],
      },
      {
        type: 'orderedList',
        content: [
          { type: 'listItem', content: [paragraph(text('first'))] },
          { type: 'listItem', content: [paragraph(text('second'))] },
        ],
      },
    ]);
  });

  it('reads a quotation, keeping its words as plain text', () => {
    const { value, unresolved } = story('> Peace be upon [[ʿAlī]]\n> and all of them.');
    expect(value?.doc.content).toEqual([
      { type: 'quotation', attrs: { translation: 'Peace be upon ʿAlī and all of them.' } },
    ]);
    expect(unresolved).toEqual([]);
  });

  it('keeps a quotation’s Arabic and reference, and points it at the passage the reference names', () => {
    const { value } = story(
      [
        '> Remember what God gave you, **when** armies came.',
        '>',
        '> اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ',
        '>',
        "> — Qur'an 33:10",
      ].join('\n'),
    );
    expect(value?.doc.content).toEqual([
      {
        type: 'quotation',
        attrs: {
          translation: 'Remember what God gave you, when armies came.',
          original: 'اذْكُرُوا نِعْمَةَ اللَّهِ عَلَيْكُمْ',
          reference: { text: "Qur'an 33:10" },
          passageId: PASSAGE,
        },
      },
    ]);
  });

  it('reads the lines of one blockquote, and a reference that names no passage stays text', () => {
    const { value } = story('> They came.\n> جَاءُوكُمْ\n> -- Bukhari 3041');
    expect(value?.doc.content).toEqual([
      {
        type: 'quotation',
        attrs: {
          translation: 'They came.',
          original: 'جَاءُوكُمْ',
          reference: { text: 'Bukhari 3041' },
        },
      },
    ]);
  });

  it('keeps the translation only of a quotation with no Arabic, and a dash line of its own is words', () => {
    const { value } = story('> A line\n> – and then another\n> – the source');
    expect(value?.doc.content).toEqual([
      {
        type: 'quotation',
        attrs: { translation: 'A line – and then another', reference: { text: 'the source' } },
      },
    ]);
  });

  it('drops a quotation that has Arabic but no translation', () => {
    expect(story('> جَاءُوكُمْ').value).toBeNull();
  });

  it('keeps the words of what a story has no tool for, as pasting does', () => {
    const { value } = story(
      '# Big\n\nSee [the page](https://example.com) and `code` <b>raw</b>.\n\n---\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n    indented code',
    );
    const json = JSON.stringify(value);
    expect(json).not.toContain('example.com');
    expect(json).not.toContain('<b>');
    expect(value?.doc.content).toEqual([
      paragraph(text('Big')),
      paragraph(text('See the page and code raw.')),
      paragraph(text('a · b')),
      paragraph(text('1 · 2')),
      paragraph(text('indented code')),
    ]);
  });

  it('is nothing for text with no words', () => {
    expect(story('').value).toBeNull();
    expect(story('\n\n---\n\n').value).toBeNull();
  });
});

describe('[[Name]] in Markdown', () => {
  it('becomes a mention when exactly one entity has the name', () => {
    const { value, unresolved } = story('Then [[ʿAlī]] spoke.');
    expect(value?.doc.content).toEqual([
      paragraph(
        text('Then '),
        { type: 'entityMention', attrs: { entityId: ALI } },
        text(' spoke.'),
      ),
    ]);
    expect(unresolved).toEqual([]);
  });

  it('stays plain text, and is reported, when the name is ambiguous or unknown', () => {
    const { value, unresolved } = story('[[Abū Sufyān]] met [[Nobody]].');
    expect(value?.doc.content).toEqual([paragraph(text('[[Abū Sufyān]] met [[Nobody]].'))]);
    expect(unresolved).toEqual([
      { name: 'Abū Sufyān', reason: 'ambiguous' },
      { name: 'Nobody', reason: 'unknown' },
    ]);
  });

  it('keeps the bold of the words around a mention', () => {
    const { value } = story('**one [[Nobody]] two**');
    expect(value?.doc.content).toEqual([paragraph(text('one [[Nobody]] two', ['bold']))]);
  });
});

describe('Markdown to an account', () => {
  it('keeps bold, italic, and mentions in paragraphs', () => {
    const { value } = account('**He** led [[ʿAlī]] and *others*.\n\nA second paragraph.');
    expect(value?.doc.content).toEqual([
      paragraph(
        text('He', ['bold']),
        text(' led '),
        { type: 'entityMention', attrs: { entityId: ALI } },
        text(' and '),
        text('others', ['italic']),
        text('.'),
      ),
      paragraph(text('A second paragraph.')),
    ]);
  });

  it('turns headings, lists, and quotations into paragraphs of their words', () => {
    const { value } = account('## Title\n\n- a\n- b\n\n> said so');
    expect(value?.doc.content).toEqual([
      paragraph(text('Title')),
      paragraph(text('a')),
      paragraph(text('b')),
      paragraph(text('said so')),
    ]);
  });

  it('is nothing for text with no words', () => {
    expect(account('   ').value).toBeNull();
  });
});
