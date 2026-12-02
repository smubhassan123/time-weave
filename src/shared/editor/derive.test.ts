import { describe, expect, it } from 'vitest';

import { type DeriveLookup, deriveRichText } from './derive';
import { RichTextReferenceError } from './errors';
import {
  ABU_BAKR,
  ACCOUNT_DOC,
  ALI,
  BADR,
  doc,
  eventRef,
  honorific,
  id,
  MAP_ASSET,
  mention,
  paragraph,
  SOURCE,
  STORY_DOC,
  text,
} from './testing/rich-text-docs';
import { parseRichTextField } from './validate';

const LOOKUP: DeriveLookup = {
  entities: {
    [ABU_BAKR]: {
      transliteration: 'Abū Bakr',
      aliases: ['Abū Bakr al-Ṣiddīq', 'أبو بكر الصديق', 'ʿAbd Allāh ibn Abī Quḥāfa'],
    },
    [ALI]: { transliteration: 'ʿAlī', aliases: ['ʿAlī ibn Abī Ṭālib', 'علي'] },
  },
  honorifics: { radi: { english: 'may God be pleased with him' } },
};

/** The derive functions take a parsed document, as the save path hands it over. */
function parsed(value: unknown) {
  const result = parseRichTextField('story', { schemaVersion: 1, doc: value });
  if (!result.ok) {
    throw new Error(JSON.stringify(result.issues));
  }
  return result.value.doc;
}

describe('deriveRichText', () => {
  it('reads every node of a story as specified', () => {
    const derived = deriveRichText(parsed(STORY_DOC), LOOKUP);
    expect(derived.text.split('\n')).toEqual([
      'Before Badr',
      'Abū Bakr marched with the Muslims.',
      'Those who marched',
      'ʿAlī',
      'Scouts',
      'God had already given you victory at Badr.',
      'وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ',
      "Qur'an 3:123",
      'The wells of Badr',
    ]);
  });

  it('lists each referenced id once, in document order', () => {
    expect(deriveRichText(parsed(STORY_DOC), LOOKUP).refs).toEqual({
      entities: [ABU_BAKR, ALI],
      events: [],
      sources: [SOURCE],
      assets: [MAP_ASSET],
    });
    const repeated = doc(
      paragraph(mention(ALI), mention(ABU_BAKR), mention(ALI)),
      paragraph(text('Badr', [eventRef(BADR)]), text(' and '), text('Uhud', [eventRef(id(9))])),
      paragraph(text('Badr again', [eventRef(BADR)])),
    );
    expect(deriveRichText(parsed(repeated), LOOKUP).refs).toEqual({
      entities: [ALI, ABU_BAKR],
      events: [BADR, id(9)],
      sources: [],
      assets: [],
    });
  });

  it('takes a quotation source from a source id and its text from a reference text', () => {
    const quotation = (reference: unknown) =>
      doc({ type: 'quotation', attrs: { translation: 'Indeed', original: null, reference } });
    const linked = deriveRichText(parsed(quotation({ sourceId: SOURCE })), LOOKUP);
    expect(linked.text).toBe('Indeed');
    expect(linked.refs.sources).toEqual([SOURCE]);
    expect(deriveRichText(parsed(quotation(null)), LOOKUP).refs.sources).toEqual([]);
  });

  it('reads an account: mention names, honorific forms, and event links', () => {
    const derived = deriveRichText(parsed(ACCOUNT_DOC), LOOKUP);
    expect(derived.text).toBe(
      'Abū Bakr may God be pleased with him stayed beside the Prophet at Badr while ʿAlī held the line.',
    );
    expect(derived.refs.events).toEqual([BADR]);
  });

  it('puts every alias of a mentioned entity in the search text, so "siddiq" finds Abu Bakr', () => {
    const derived = deriveRichText(parsed(doc(paragraph(mention(ABU_BAKR)))), LOOKUP);
    expect(derived.text).toBe('Abū Bakr');
    expect(derived.search).toContain('siddiq');
    expect(derived.search).toContain('ابو بكر الصديق');
    expect(derived.search).toContain('abd allah ibn abi quhafa');
    expect(derived.search).not.toContain('ali');
  });

  it('adds the aliases of an entity once however often it is mentioned', () => {
    const derived = deriveRichText(
      parsed(doc(paragraph(mention(ALI), text(' and '), mention(ALI)))),
      LOOKUP,
    );
    expect(derived.search.split('ali ibn abi talib')).toHaveLength(2);
  });

  it('finds a renamed entity under its new name, with the document unchanged', () => {
    const body = parsed(doc(paragraph(mention(ABU_BAKR), text(' led the prayer.'))));
    const before = JSON.stringify(body);
    const renamed: DeriveLookup = {
      ...LOOKUP,
      entities: {
        ...LOOKUP.entities,
        [ABU_BAKR]: { transliteration: 'ʿAtīq', aliases: ['ʿAtīq ibn Abī Quḥāfa'] },
      },
    };
    const derived = deriveRichText(body, renamed);
    expect(derived.text).toBe('ʿAtīq led the prayer.');
    expect(derived.search).toContain('atiq');
    expect(derived.search).not.toContain('siddiq');
    expect(JSON.stringify(body)).toBe(before);
  });

  it('puts a heading, each list item, and each paragraph on its own line', () => {
    const derived = deriveRichText(
      parsed(
        doc(
          paragraph(text('One '), text('two', [{ type: 'bold' }])),
          { type: 'paragraph' },
          paragraph(text('   ')),
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [paragraph(text('a')), paragraph(text('b'))] },
              { type: 'listItem', content: [paragraph(text('c'))] },
            ],
          },
        ),
      ),
      LOOKUP,
    );
    expect(derived.text).toBe('One two\na\nb\nc');
    expect(derived.search).toBe('one two a b c');
  });

  it('throws a typed error for an entity or honorific the lookup lacks', () => {
    expect(() => deriveRichText(parsed(doc(paragraph(mention(id(8))))), LOOKUP)).toThrow(
      RichTextReferenceError,
    );
    expect(() => deriveRichText(parsed(doc(paragraph(honorific('salawat')))), LOOKUP)).toThrow(
      new RichTextReferenceError('honorific', 'salawat'),
    );
  });
});
