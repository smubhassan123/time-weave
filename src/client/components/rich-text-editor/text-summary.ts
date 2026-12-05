import { entityNamesV1Schema, honorificForms, mentionNames } from '@/shared/conventions';
import { RichTextReferenceError, deriveRichText, renderRichText } from '@/shared/editor';
import type { RenderContext, Doc } from '@/shared/editor';
import { fillTemplate } from '@/shared/helpers';
import type { EventListItem, SimilarEntityCandidate, SourceOption } from '@/shared/model';
import { strings } from '@/shared/strings';

import { assetUrl } from './media';

const text = strings.richTextEditor.status;

/** What the editor knows of the workspace, to read a text the way a reader would. */
export interface TextWorld {
  readonly people: readonly SimilarEntityCandidate[];
  readonly events: readonly EventListItem[];
  readonly sources: readonly SourceOption[];
}

/** How a mention reads, from the names of an entity: the one rule the public pages also use. */
function nameOf(entity: SimilarEntityCandidate) {
  const names = entityNamesV1Schema.safeParse(entity.names);
  return mentionNames(entity.displayName, names.success ? names.data : null);
}

/**
 * The renderer's context for the editor's preview (plan 7.9, "Previews"): the same shape the
 * public pages build from a release, built from the draft workspace. Links lead nowhere, and an
 * image is read through the author's own asset route.
 */
export function previewContext(doc: Doc, world: TextWorld): RenderContext {
  const assets = doc.content.flatMap((block) =>
    block.type === 'image' ? [block.attrs.assetId] : [],
  );
  return {
    entities: Object.fromEntries(
      world.people.map((entity) => [
        entity.id,
        {
          href: '#',
          ...nameOf(entity),
          ...(entity.honorificKey === null ? {} : { honorificKey: entity.honorificKey }),
        },
      ]),
    ),
    events: Object.fromEntries(world.events.map((event) => [event.id, { href: '#' }])),
    sources: Object.fromEntries(
      world.sources.map((source) => [source.id, { href: '#', title: source.title }]),
    ),
    assets: Object.fromEntries(assets.map((id) => [id, { src: assetUrl(id), srcset: '' }])),
    honorifics: honorificForms,
  };
}

/** The draft as a reader's page would show it (plan 7.10: the one renderer). */
export const previewHtml = (doc: Doc, world: TextWorld): string =>
  renderRichText(doc, previewContext(doc, world));

/** The draft as a reader's page would show it, or `null` when it points at something missing. */
export function previewHtmlOrNull(doc: Doc, world: TextWorld): string | null {
  try {
    return previewHtml(doc, world);
  } catch (error) {
    if (error instanceof RichTextReferenceError) {
      return null;
    }
    throw error;
  }
}

export interface TextCounts {
  readonly words: number;
  readonly mentioned: number;
  readonly images: number;
  readonly videos: number;
}

/** Words, the people and groups mentioned, and the media a text holds. */
export function countsOf(doc: Doc, people: readonly SimilarEntityCandidate[]): TextCounts {
  const derived = deriveRichText(doc, {
    entities: Object.fromEntries(
      people.map((entity) => [
        entity.id,
        { transliteration: nameOf(entity).transliteration, aliases: [] },
      ]),
    ),
    honorifics: Object.fromEntries(
      Object.entries(honorificForms).map(([key, forms]) => [key, { english: forms.english }]),
    ),
  });
  return {
    words: derived.text === '' ? 0 : derived.text.split(/\s+/u).length,
    mentioned: derived.refs.entities.length,
    images: doc.content.filter((block) => block.type === 'image').length,
    videos: doc.content.filter((block) => block.type === 'video').length,
  };
}

const plural = (count: number, one: string, many: string): string =>
  count === 1 ? one : fillTemplate(many, { count: String(count) });

/** The parts of the status line that describe the text: words, mentions, media. */
export function countParts(counts: TextCounts): string[] {
  return [
    plural(counts.words, text.word, text.words),
    plural(counts.mentioned, text.mentionedOne, text.mentioned),
    ...(counts.images === 0 ? [] : [plural(counts.images, text.image, text.images)]),
    ...(counts.videos === 0 ? [] : [plural(counts.videos, text.video, text.videos)]),
  ];
}
