import { describe, expect, it } from 'vitest';

import { hrefs } from '@/shared/model';

import { RichTextReferenceError } from './errors';
import { pointSourcesAt, type RenderContext, renderRichText, splitOpening } from './render';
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

const RADI = {
  ligature: 'رضي الله عنه',
  english: 'may God be pleased with him',
  abbreviation: '(r)',
};

function context(overrides: Partial<RenderContext> = {}): RenderContext {
  return {
    entities: {
      [ABU_BAKR]: {
        href: '/r/7/lives/abu-bakr',
        transliteration: 'Abū Bakr',
        arabic: 'أبو بكر',
        honorificKey: 'radi',
      },
      [ALI]: { href: '/r/7/lives/ali', transliteration: 'ʿAlī' },
    },
    events: { [BADR]: { href: '/r/7/events/badr' } },
    sources: {
      [SOURCE]: { title: 'Sīrat Ibn Hishām' },
    },
    assets: {
      [MAP_ASSET]: {
        src: '/img/r/7/badr-800.jpg',
        srcset: '/img/r/7/badr-400.jpg 400w, /img/r/7/badr-800.jpg 800w',
      },
    },
    honorifics: { radi: RADI },
    ...overrides,
  };
}

/** The renderer takes a parsed document, as the save path hands it over. */
function parsed(value: unknown, schemaVersion = 1) {
  const result = parseRichTextField('story', { schemaVersion, doc: value });
  if (!result.ok) {
    throw new Error(JSON.stringify(result.issues));
  }
  return result.value.doc;
}

const ARABIC = (value: string) => `<bdi lang="ar" dir="rtl" class="rich-arabic">${value}</bdi>`;
const HONORIFIC_RADI =
  `<span class="honorific"><span class="honorific-ligature">${ARABIC(RADI.ligature)}</span>` +
  `<span class="honorific-english">${RADI.english}</span>` +
  `<span class="honorific-abbreviation">${RADI.abbreviation}</span></span>`;
const ABU_BAKR_LINK =
  '<a class="mention" href="/r/7/lives/abu-bakr"><span class="name-latin">Abū Bakr</span>' +
  `<span class="name-arabic">${ARABIC('أبو بكر')}</span></a>`;

// The v1 golden: an old release's document must render to this string for as long as version 1
// is retained. Any change to the output for version 1 must fail here, so change it only with a
// deliberate schema version bump that keeps the old output.
const STORY_V1_GOLDEN =
  '<h2 dir="auto">Before Badr</h2>' +
  `<p dir="auto">${ABU_BAKR_LINK} ${HONORIFIC_RADI} marched with the Muslims.` +
  `<sup class="citation"><a href="#source-${SOURCE}" aria-label="Source, \u2068Sīrat Ibn Hishām\u2069, \u2068vol. 2, p. 14\u2069">1</a></sup></p>` +
  '<h3 dir="auto">Those who marched</h3>' +
  '<ul><li dir="auto"><p dir="auto"><a class="mention" href="/r/7/lives/ali"><span class="name-latin" data-solo="">ʿAlī</span></a></p></li></ul>' +
  '<ol><li dir="auto"><p dir="auto">Scouts</p></li></ol>' +
  '<blockquote class="quotation">' +
  `<p class="quotation-original" dir="rtl">${ARABIC('وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ')}</p>` +
  '<p class="quotation-translation" dir="auto">God had already given you victory at Badr.</p>' +
  '<cite dir="auto">Qur&#39;an 3:123</cite></blockquote>' +
  '<figure class="image image-full"><img src="/img/r/7/badr-800.jpg" srcset="/img/r/7/badr-400.jpg 400w, /img/r/7/badr-800.jpg 800w" loading="lazy" alt="The wells of Badr"><figcaption dir="auto">The wells of Badr</figcaption></figure>' +
  '<figure class="video" data-provider="youtube" data-video-id="dQw4w9WgXcQ" data-start="10" data-end="20"><button type="button" class="video-play">Play video</button></figure>';

const ACCOUNT_V1_GOLDEN =
  `<p dir="auto">${ABU_BAKR_LINK} ${HONORIFIC_RADI} stayed beside the Prophet at ` +
  '<a class="event-ref" href="/r/7/events/badr"><strong>Badr</strong></a>' +
  '<em> while </em>' +
  '<a class="mention" href="/r/7/lives/ali"><span class="name-latin" data-solo="">ʿAlī</span></a> held the line.</p>';

describe('renderRichText', () => {
  it('renders every node of a story: the version 1 golden', () => {
    expect(renderRichText(parsed(STORY_DOC), context())).toBe(STORY_V1_GOLDEN);
  });

  it('renders every mark, a mention, and an honorific node of a short field: the version 1 golden', () => {
    const noKey = context({
      entities: {
        [ABU_BAKR]: { href: '/r/7/lives/abu-bakr', transliteration: 'Abū Bakr', arabic: 'أبو بكر' },
        [ALI]: { href: '/r/7/lives/ali', transliteration: 'ʿAlī' },
      },
    });
    expect(renderRichText(parsed(ACCOUNT_DOC), noKey)).toBe(ACCOUNT_V1_GOLDEN);
  });

  it('nests marks the same way whatever order they are stored in', () => {
    const marks = (...list: unknown[]) =>
      renderRichText(parsed(doc(paragraph(text('Badr', list)))), context());
    const expected =
      '<p dir="auto"><a class="event-ref" href="/r/7/events/badr"><strong><em>Badr</em></strong></a></p>';
    expect(marks({ type: 'bold' }, { type: 'italic' }, eventRef(BADR))).toBe(expected);
    expect(marks(eventRef(BADR), { type: 'italic' }, { type: 'bold' })).toBe(expected);
  });

  // The same pure function runs in the browser and on the server, so a plain-data doc and
  // context give the same string in both. This checks the parts that could differ: a second
  // call, and a document and context that went through JSON, as they do over the wire.
  it('gives identical output on every call and for a JSON round-tripped input', () => {
    const first = renderRichText(parsed(STORY_DOC), context());
    expect(renderRichText(parsed(STORY_DOC), context())).toBe(first);
    const cloned = JSON.parse(JSON.stringify({ doc: STORY_DOC, context: context() })) as {
      doc: unknown;
      context: RenderContext;
    };
    expect(renderRichText(parsed(cloned.doc), cloned.context)).toBe(first);
  });

  it('escapes text, captions, names, and attribute values', () => {
    const hostile = context({
      entities: {
        [ALI]: { href: '/r/7/lives/"x"', transliteration: '<b>ʿAlī</b> & "co"', arabic: '<علي>' },
      },
      assets: {
        [MAP_ASSET]: { src: '/img/a.jpg?x=1&y="2"', srcset: '/img/a.jpg 1x' },
      },
    });
    const html = renderRichText(
      parsed(
        doc(paragraph(text('<script>alert(1)</script> "quoted" & \'single\''), mention(ALI)), {
          type: 'image',
          attrs: {
            assetId: MAP_ASSET,
            caption: '"><img src=x onerror=alert(1)>',
            classification: 'map',
            width: 'column',
          },
        }),
      ),
      hostile,
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<b>');
    expect(html).toContain(
      '&lt;script&gt;alert(1)&lt;/script&gt; &quot;quoted&quot; &amp; &#39;single&#39;',
    );
    expect(html).toContain('href="/r/7/lives/&quot;x&quot;"');
    expect(html).toContain('&lt;b&gt;ʿAlī&lt;/b&gt; &amp; &quot;co&quot;');
    expect(html).toContain('src="/img/a.jpg?x=1&amp;y=&quot;2&quot;"');
    expect(html).toContain('alt="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"');
  });

  it('shows a renamed entity under its new name with the document unchanged', () => {
    const body = parsed(doc(paragraph(mention(ABU_BAKR), text(' led the prayer.'))));
    const before = JSON.stringify(body);
    const renamed = context({
      entities: {
        [ABU_BAKR]: { href: '/r/8/lives/abu-bakr', transliteration: 'ʿAtīq' },
      },
    });
    expect(renderRichText(body, context())).toContain('Abū Bakr');
    const html = renderRichText(body, renamed);
    expect(html).toContain('<span class="name-latin" data-solo="">ʿAtīq</span>');
    expect(html).not.toContain('Abū Bakr');
    expect(JSON.stringify(body)).toBe(before);
  });

  describe('reader display choices', () => {
    it('emits every script and every honorific form, so one HTML serves every reader', () => {
      const html = renderRichText(
        parsed(doc(paragraph(mention(ABU_BAKR), mention(ALI), honorific('radi')))),
        context(),
      );
      for (const part of [
        'name-latin',
        'name-arabic',
        'honorific-ligature',
        'honorific-english',
        'honorific-abbreviation',
        RADI.ligature,
        RADI.english,
        RADI.abbreviation,
        'أبو بكر',
      ]) {
        expect(html).toContain(part);
      }
      // No reader setting is an input, so there is none to leak into the markup.
      expect(html).not.toMatch(/data-(names|honorific)=/);
    });

    it('leaves an honorific the author typed as plain text', () => {
      const html = renderRichText(
        parsed(doc(paragraph(mention(ALI), text(' (pbuh) ﷺ peace be upon him')))),
        context(),
      );
      expect(html).toContain(`</a> (pbuh) ${ARABIC('ﷺ')} peace be upon him</p>`);
      expect(html).not.toContain('class="honorific"');
    });

    it('gives a mention the honorific of its entity only when the entity has a key', () => {
      const html = renderRichText(
        parsed(doc(paragraph(mention(ABU_BAKR), mention(ALI)))),
        context(),
      );
      expect(html.match(/class="honorific"/g)).toHaveLength(1);
    });
  });

  describe('redirects and missing references', () => {
    const merged = id(20);
    const archived = id(21);
    const oldEvent = id(22);

    it('follows a chain of entity redirects to the entity that holds the name', () => {
      const html = renderRichText(
        parsed(doc(paragraph(mention(merged)))),
        context({
          entities: {
            ...context().entities,
            [merged]: { redirectTo: archived },
            [archived]: { redirectTo: ALI },
          },
        }),
      );
      expect(html).toContain('href="/r/7/lives/ali"');
      expect(html).toContain('ʿAlī');
    });

    it('follows a chain of event redirects', () => {
      const middle = id(23);
      const html = renderRichText(
        parsed(doc(paragraph(text('Badr', [eventRef(oldEvent)])))),
        context({
          events: {
            [BADR]: { href: '/r/7/events/badr' },
            [oldEvent]: { redirectTo: middle },
            [middle]: { redirectTo: BADR },
          },
        }),
      );
      expect(html).toContain('href="/r/7/events/badr"');
    });

    it('throws on a redirect cycle', () => {
      const loop = context({
        entities: { [merged]: { redirectTo: archived }, [archived]: { redirectTo: merged } },
        events: { [oldEvent]: { redirectTo: oldEvent } },
      });
      expect(() => renderRichText(parsed(doc(paragraph(mention(merged)))), loop)).toThrow(
        new RichTextReferenceError('entity', merged, 'redirect-cycle'),
      );
      expect(() =>
        renderRichText(parsed(doc(paragraph(text('x', [eventRef(oldEvent)])))), loop),
      ).toThrow(new RichTextReferenceError('event', oldEvent, 'redirect-cycle'));
    });

    it('throws on a missing target, source, asset, or honorific', () => {
      const missingEntity = doc(paragraph(mention(id(30))));
      expect(() => renderRichText(parsed(missingEntity), context())).toThrow(
        new RichTextReferenceError('entity', id(30)),
      );
      const dangling = context({ entities: { [merged]: { redirectTo: id(31) } } });
      expect(() => renderRichText(parsed(doc(paragraph(mention(merged)))), dangling)).toThrow(
        new RichTextReferenceError('entity', id(31)),
      );
      expect(() =>
        renderRichText(parsed(doc(paragraph(text('x', [eventRef(id(32))])))), context()),
      ).toThrow(new RichTextReferenceError('event', id(32)));
      expect(() => renderRichText(parsed(STORY_DOC), context({ sources: {} }))).toThrow(
        new RichTextReferenceError('source', SOURCE),
      );
      expect(() => renderRichText(parsed(STORY_DOC), context({ assets: {} }))).toThrow(
        new RichTextReferenceError('asset', MAP_ASSET),
      );
      expect(() => renderRichText(parsed(doc(paragraph(honorific('salawat')))), context())).toThrow(
        new RichTextReferenceError('honorific', 'salawat'),
      );
    });
  });

  it('links a quotation to its source on the same page when the reference is a source id', () => {
    const html = renderRichText(
      parsed(
        doc({
          type: 'quotation',
          attrs: { translation: 'Indeed', original: null, reference: { sourceId: SOURCE } },
        }),
      ),
      context(),
    );
    expect(html).toBe(
      '<blockquote class="quotation"><p class="quotation-translation" dir="auto">Indeed</p>' +
        `<cite dir="auto"><a href="#source-${SOURCE}">Sīrat Ibn Hishām</a></cite></blockquote>`,
    );
  });

  it('renders the text of a quotation that points at a passage, as it was copied', () => {
    const quotation = (attrs: Record<string, unknown>) =>
      doc({
        type: 'quotation',
        attrs: {
          translation: 'God had already given you victory at Badr.',
          original: 'وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ',
          reference: { text: 'Qur’an 3:123' },
          ...attrs,
        },
      });
    const pointing = renderRichText(
      parsed(quotation({ passageId: '00000000-0000-4000-8000-0000000000a1' }), 2),
      context(),
    );
    const free = renderRichText(parsed(quotation({})), context());
    expect(pointing).toContain('God had already given you victory at Badr.');
    expect(pointing).toContain(ARABIC('وَلَقَدْ نَصَرَكُمُ اللَّهُ بِبَدْرٍ'));
    expect(pointing).toContain('Qur’an 3:123');
    // The passage is where the text came from; the page shows the same text either way.
    expect(pointing).toBe(free);
  });

  it('renders an image with no caption, and a video with no end', () => {
    const html = renderRichText(
      parsed(
        doc(
          {
            type: 'image',
            attrs: { assetId: MAP_ASSET, caption: null, classification: null, width: 'column' },
          },
          { type: 'video', attrs: { provider: 'youtube', videoId: 'abc_123', start: 0 } },
        ),
      ),
      context(),
    );
    expect(html).toContain('class="image image-column"');
    expect(html).toContain('alt="">');
    expect(html).not.toContain('figcaption');
    expect(html).toContain('data-start="0"><button');
    expect(html).not.toContain('data-end');
  });

  describe('mixed directions (plan 7.9)', () => {
    it('gives every block a direction taken from its content', () => {
      const html = renderRichText(parsed(STORY_DOC), context());
      for (const tag of ['<h2 ', '<h3 ', '<p ', '<li ']) {
        for (const opening of html.split(tag).slice(1)) {
          expect(opening.startsWith('dir="auto"') || opening.startsWith('class=')).toBe(true);
        }
      }
      expect(html).toContain('<p dir="auto">');
      expect(html).not.toMatch(/<(p|h2|h3|li)>/);
      expect(html).toContain('<p class="quotation-original" dir="rtl">');
    });

    it('isolates an Arabic phrase typed in English text, with its words together', () => {
      const html = renderRichText(
        parsed(doc(paragraph(text('He said قال أبو بكر (twice) in 2025.', [{ type: 'bold' }])))),
        context(),
      );
      expect(html).toBe(
        `<p dir="auto"><strong>He said ${ARABIC('قال أبو بكر')} (twice) in 2025.</strong></p>`,
      );
    });

    it('leaves text with no Arabic as it was, and isolates each separate phrase', () => {
      const plain = renderRichText(parsed(doc(paragraph(text('Plain & simple.')))), context());
      expect(plain).toBe('<p dir="auto">Plain &amp; simple.</p>');
      const two = renderRichText(parsed(doc(paragraph(text('a بدر b أحد c')))), context());
      expect(two).toBe(`<p dir="auto">a ${ARABIC('بدر')} b ${ARABIC('أحد')} c</p>`);
    });

    it('isolates Arabic in a translation, a caption, and a reference', () => {
      const html = renderRichText(
        parsed(
          doc({
            type: 'quotation',
            attrs: { translation: 'Read اقرأ', original: null, reference: { text: 'سورة 96' } },
          }),
        ),
        context(),
      );
      expect(html).toContain(`Read ${ARABIC('اقرأ')}</p>`);
      expect(html).toContain(`<cite dir="auto">${ARABIC('سورة')} 96</cite>`);
    });
  });

  it('numbers citations in order of appearance', () => {
    const cite = { type: 'citation', attrs: { sourceId: SOURCE } };
    const html = renderRichText(
      parsed(doc(paragraph(text('a'), cite, text('b'), cite))),
      context(),
    );
    expect(html.match(/>(\d)<\/a><\/sup>/g)).toEqual(['>1</a></sup>', '>2</a></sup>']);
  });

  it('links every citation to the id the page gives the listed source', () => {
    const cite = { type: 'citation', attrs: { sourceId: SOURCE } };
    const html = renderRichText(parsed(doc(paragraph(text('a'), cite, cite))), context());
    expect(html.match(/href="([^"]*)"/g)).toEqual([
      `href="#${hrefs.sourceAnchor(SOURCE)}"`,
      `href="#${hrefs.sourceAnchor(SOURCE)}"`,
    ]);
  });
});

describe('pointSourcesAt', () => {
  const cite = { type: 'citation', attrs: { sourceId: SOURCE } };
  const html = renderRichText(
    parsed(doc(paragraph(text('a'), cite), paragraph(text('href="#source-x"')))),
    context(),
  );

  it('moves each source link to the page that lists the sources and leaves other links alone', () => {
    const moved = pointSourcesAt(html, '/r/7/lives/ali/read/badr');
    expect(moved).toContain(`href="/r/7/lives/ali/read/badr#source-${SOURCE}"`);
    expect(moved).not.toContain(`href="#source-${SOURCE}"`);
  });

  it('cannot be fooled by text that looks like a link, which the renderer escapes', () => {
    expect(html).toContain('href=&quot;#source-x&quot;');
    expect(pointSourcesAt(html, '/p')).toContain('href=&quot;#source-x&quot;');
  });
});

describe('splitOpening', () => {
  it('ends the opening with the first paragraph, and keeps everything after it', () => {
    const html = renderRichText(
      parsed(doc(paragraph(text('One')), paragraph(text('Two')), paragraph(text('Three')))),
      context(),
    );
    const { opening, rest } = splitOpening(html);
    expect(opening).toBe('<p dir="auto">One</p>');
    expect(opening + rest).toBe(html);
    expect(rest).toContain('Two');
    expect(rest).toContain('Three');
  });

  it('is not fooled by text that looks like a closing tag, which the renderer escapes', () => {
    const html = renderRichText(
      parsed(doc(paragraph(text('a </p> b')), paragraph(text('c')))),
      context(),
    );
    const { opening, rest } = splitOpening(html);
    expect(opening).toContain('a &lt;/p&gt; b');
    expect(rest).toContain('c');
  });

  it('treats a text that does not start with a paragraph as all opening, so a list is never cut', () => {
    const list = '<ul><li><p dir="auto">x</p></li></ul><p dir="auto">after</p>';
    expect(splitOpening(list)).toEqual({ opening: list, rest: '' });
    expect(splitOpening('<h2>A</h2><p>B</p>').rest).toBe('');
    expect(splitOpening('')).toEqual({ opening: '', rest: '' });
  });
});
