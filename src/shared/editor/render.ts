import { assertNever, escapeHtml, isolate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { arabicRuns } from './arabic-runs';
import type { Block, Doc, Inline, ListItem } from './doc-types';
import { RichTextReferenceError } from './errors';

interface Redirect {
  redirectTo: string;
}

/** Everything the renderer reads besides the document: plain data the caller builds. */
export interface RenderContext {
  /** A mention. `href` is the entity's page; `arabic` and `honorificKey` are optional. */
  entities: Readonly<
    Record<
      string,
      { href: string; transliteration: string; arabic?: string; honorificKey?: string } | Redirect
    >
  >;
  events: Readonly<Record<string, { href: string } | Redirect>>;
  /** A cited source: the title that names it. A citation links to where the page lists it. */
  sources: Readonly<Record<string, { title: string }>>;
  /** An image: its URL and its `srcset`. */
  assets: Readonly<Record<string, { src: string; srcset: string }>>;
  honorifics: Readonly<Record<string, { ligature: string; english: string; abbreviation: string }>>;
}

/** Follows `redirectTo` entries to the entry that holds data. A loop is an error, not a hang. */
function resolve<T extends object>(
  table: Readonly<Record<string, T | Redirect>>,
  id: string,
  kind: 'entity' | 'event',
): T {
  const seen = new Set<string>();
  let current = id;
  for (;;) {
    if (seen.has(current)) {
      throw new RichTextReferenceError(kind, current, 'redirect-cycle');
    }
    seen.add(current);
    const entry = table[current];
    if (entry === undefined) {
      throw new RichTextReferenceError(kind, current);
    }
    if (!('redirectTo' in entry)) {
      return entry;
    }
    current = entry.redirectTo;
  }
}

function lookup<T>(
  table: Readonly<Record<string, T>>,
  id: string,
  kind: 'source' | 'asset' | 'honorific',
): T {
  const entry = table[id];
  if (entry === undefined) {
    throw new RichTextReferenceError(kind, id);
  }
  return entry;
}

/** Where a citation goes: the listed source on the same page. */
const sourceLink = (sourceId: string): string => `#${escapeHtml(hrefs.sourceAnchor(sourceId))}`;

/**
 * The same HTML with each source link pointing into `page` instead of the page it is shown on,
 * for a view that lists no sources itself. Text is escaped, so only the renderer writes
 * `href="#source-`.
 */
export function pointSourcesAt(html: string, page: string): string {
  return html.replaceAll(`href="${sourceLink('')}`, `href="${escapeHtml(page)}${sourceLink('')}`);
}

/**
 * The opening of rendered text and what follows it, for a view that shows the first paragraph
 * and offers the rest ("Read in full"). The renderer writes a paragraph as `<p ...>...</p>` and
 * escapes every `<` in text, so when the text starts with a paragraph the first `</p>` is its
 * end. Text that starts with anything else (a heading, a list) is all opening: cutting it at a
 * `</p>` could cut a list in half.
 */
export function splitOpening(html: string): { opening: string; rest: string } {
  const close = '</p>';
  const end = html.startsWith('<p') ? html.indexOf(close) : -1;
  const at = end === -1 ? html.length : end + close.length;
  return { opening: html.slice(0, at), rest: html.slice(at) };
}

const arabic = (value: string): string =>
  `<bdi lang="ar" dir="rtl" class="rich-arabic">${escapeHtml(value)}</bdi>`;

/** Escaped text with each Arabic phrase isolated, as the names and honorifics already are. */
function isolateArabic(value: string): string {
  let html = '';
  let end = 0;
  for (const run of arabicRuns(value)) {
    html += escapeHtml(value.slice(end, run.start)) + arabic(value.slice(run.start, run.end));
    end = run.end;
  }
  return html + escapeHtml(value.slice(end));
}

/**
 * Each block takes its direction from its content: the browser reads the first strong
 * character. Written as an attribute, so the string is the same on the server and in the browser.
 */
const AUTO = ' dir="auto"';

/** All three forms; the reader's choice is applied by CSS on `data-honorific`. */
function honorificHtml(forms: { ligature: string; english: string; abbreviation: string }): string {
  return (
    '<span class="honorific">' +
    `<span class="honorific-ligature">${arabic(forms.ligature)}</span>` +
    `<span class="honorific-english">${escapeHtml(forms.english)}</span>` +
    `<span class="honorific-abbreviation">${escapeHtml(forms.abbreviation)}</span>` +
    '</span>'
  );
}

/** Both scripts; the reader's choice is applied by CSS on `data-names`. */
function nameHtml(transliteration: string, arabicName: string | undefined): string {
  if (arabicName === undefined) {
    return `<span class="name-latin" data-solo="">${escapeHtml(transliteration)}</span>`;
  }
  return (
    `<span class="name-latin">${escapeHtml(transliteration)}</span>` +
    `<span class="name-arabic">${arabic(arabicName)}</span>`
  );
}

/**
 * Turns a parsed document into HTML. It is a pure function of its two arguments, with no DOM
 * and no state between calls, so the browser (previews) and the server (publishing) produce the
 * same string for the same input by construction.
 *
 * The caller builds `context` for one release: every `href` and `src` is already pinned to it.
 * Text, names, and every attribute value are escaped here; a link can only be a URL from the
 * context, never one stored in the document. Reader display choices are not applied: each
 * mention and honorific carries all its forms, and CSS shows the reader's pick, so one cached
 * copy serves every reader. The output has no wrapper element: the caller provides the container.
 *
 * Mixed directions (plan 7.9, 10.9): every block has `dir="auto"` so it takes its direction from
 * its content, and each Arabic phrase in the text is isolated in a `bdi`, as names and
 * honorifics are, so the punctuation and numbers around it stay in place.
 *
 * Mentions and event links follow `redirectTo` chains. A missing or looping reference throws a
 * `RichTextReferenceError`, since publishing guarantees both are fine.
 */
export function renderRichText(doc: Doc, context: RenderContext): string {
  let citationNumber = 0;

  const text = (node: Extract<Inline, { type: 'text' }>): string => {
    let html = isolateArabic(node.text);
    // Innermost first, in a fixed order, so the same marks always nest the same way.
    const marks = node.marks ?? [];
    if (marks.some((mark) => mark.type === 'italic')) {
      html = `<em>${html}</em>`;
    }
    if (marks.some((mark) => mark.type === 'bold')) {
      html = `<strong>${html}</strong>`;
    }
    for (const mark of marks) {
      if (mark.type === 'eventRef') {
        const { href } = resolve(context.events, mark.attrs.eventId, 'event');
        html = `<a class="event-ref" href="${escapeHtml(href)}">${html}</a>`;
      }
    }
    return html;
  };

  const inline = (node: Inline): string => {
    switch (node.type) {
      case 'text':
        return text(node);
      case 'entityMention': {
        const entity = resolve(context.entities, node.attrs.entityId, 'entity');
        const link =
          `<a class="mention" href="${escapeHtml(entity.href)}">` +
          `${nameHtml(entity.transliteration, entity.arabic)}</a>`;
        if (entity.honorificKey === undefined) {
          return link;
        }
        return `${link} ${honorificHtml(lookup(context.honorifics, entity.honorificKey, 'honorific'))}`;
      }
      case 'honorific':
        return ` ${honorificHtml(lookup(context.honorifics, node.attrs.key, 'honorific'))}`;
      case 'citation': {
        citationNumber += 1;
        const source = lookup(context.sources, node.attrs.sourceId, 'source');
        const label = [strings.richText.source, source.title, node.attrs.locator]
          .filter((part) => part !== null && part !== undefined)
          .map((part, index) => (index === 0 ? part : isolate(part)))
          .join(', ');
        return `<sup class="citation"><a href="${sourceLink(node.attrs.sourceId)}" aria-label="${escapeHtml(label)}">${String(citationNumber)}</a></sup>`;
      }
      default:
        return assertNever(node);
    }
  };

  const inlines = (content: readonly Inline[] | undefined): string =>
    (content ?? []).map(inline).join('');

  const listItem = (item: ListItem): string =>
    `<li${AUTO}>${item.content.map((paragraph) => `<p${AUTO}>${inlines(paragraph.content)}</p>`).join('')}</li>`;

  const block = (node: Block): string => {
    switch (node.type) {
      case 'paragraph':
        return `<p${AUTO}>${inlines(node.content)}</p>`;
      case 'heading':
        return `<h${String(node.attrs.level)}${AUTO}>${inlines(node.content)}</h${String(node.attrs.level)}>`;
      case 'bulletList':
        return `<ul>${node.content.map(listItem).join('')}</ul>`;
      case 'orderedList':
        return `<ol>${node.content.map(listItem).join('')}</ol>`;
      case 'quotation': {
        const { translation, original, reference } = node.attrs;
        let cite = '';
        if (reference !== null && reference !== undefined) {
          if ('sourceId' in reference) {
            const source = lookup(context.sources, reference.sourceId, 'source');
            cite = `<cite${AUTO}><a href="${sourceLink(reference.sourceId)}">${escapeHtml(source.title)}</a></cite>`;
          } else {
            cite = `<cite${AUTO}>${isolateArabic(reference.text)}</cite>`;
          }
        }
        const originalHtml =
          original === null || original === undefined
            ? ''
            : `<p class="quotation-original" dir="rtl">${arabic(original)}</p>`;
        return `<blockquote class="quotation">${originalHtml}<p class="quotation-translation"${AUTO}>${isolateArabic(translation)}</p>${cite}</blockquote>`;
      }
      case 'image': {
        const { assetId, caption, width } = node.attrs;
        const asset = lookup(context.assets, assetId, 'asset');
        const alt = caption ?? '';
        const figcaption =
          caption === null || caption === undefined
            ? ''
            : `<figcaption${AUTO}>${isolateArabic(caption)}</figcaption>`;
        return `<figure class="image image-${width}"><img src="${escapeHtml(asset.src)}" srcset="${escapeHtml(asset.srcset)}" loading="lazy" alt="${escapeHtml(alt)}">${figcaption}</figure>`;
      }
      case 'video': {
        const { provider, videoId, start, end } = node.attrs;
        const endAttribute = end === null || end === undefined ? '' : ` data-end="${String(end)}"`;
        return `<figure class="video" data-provider="${escapeHtml(provider)}" data-video-id="${escapeHtml(videoId)}" data-start="${String(start)}"${endAttribute}><button type="button" class="video-play">${escapeHtml(strings.richText.playVideo)}</button></figure>`;
      }
      default:
        return assertNever(node);
    }
  };

  return doc.content.map(block).join('');
}
