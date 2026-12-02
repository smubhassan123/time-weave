import 'server-only';

import { z } from 'zod';

import type { PublishedRelease } from '@/server/repo/public-release';
import { lookupEntry } from '@/server/rich-text-lookup';
import { entityNamesV1Schema, honorifics } from '@/shared/conventions';
import { parseRichTextField, renderRichText } from '@/shared/editor';
import type { RenderContext, RichTextField } from '@/shared/editor';
import { hrefs } from '@/shared/model';
import type { Json } from '@/shared/types';

import type { PublicDeps } from './deps';

/**
 * Rich text for readers: the one shared renderer (plan 7.10) run on the server at read time. A
 * release is immutable, so the HTML is the same on every request and the response carrying it
 * is cached per pinned version. Display choices (script, honorific form) are left to the
 * browser: every mention carries all its forms.
 */

/** A stored field: the document, its schema version, and the ids it refers to. */
export interface StoredRichText {
  readonly field: RichTextField;
  readonly doc: Json | null;
  readonly schemaVersion: number | null;
  readonly refs: Json | null;
}

const refsSchema = z.looseObject({
  entities: z.array(z.string()).default([]),
  events: z.array(z.string()).default([]),
  sources: z.array(z.string()).default([]),
  assets: z.array(z.string()).default([]),
});

const HONORIFIC_FORMS: RenderContext['honorifics'] = Object.fromEntries(
  Object.entries(honorifics).map(([key, honorific]) => [key, honorific.forms]),
);

/** The context for the documents of one response: the names, titles, and links they refer to. */
async function contextOf(
  deps: PublicDeps,
  release: PublishedRelease,
  refs: z.infer<typeof refsSchema>[],
): Promise<RenderContext> {
  const ids = (pick: (refs: z.infer<typeof refsSchema>) => string[]) => [
    ...new Set(refs.flatMap(pick)),
  ];
  const [entities, sources] = await Promise.all([
    deps.repos.content.entities(
      release,
      ids((r) => r.entities),
    ),
    deps.repos.content.sources(
      release,
      ids((r) => r.sources),
    ),
  ]);
  const number = release.number;
  return {
    entities: Object.fromEntries(
      entities.map((entity) => {
        const names = entityNamesV1Schema.safeParse(entity.version.names);
        const parsed = names.success ? names.data : null;
        return [
          entity.id,
          {
            href: hrefs.entity(number, entity.id),
            transliteration: lookupEntry(
              entity.version.display_name,
              entity.version.aliases,
              parsed,
            ).transliteration,
            ...(parsed?.arabic === undefined ? {} : { arabic: parsed.arabic }),
            ...(entity.version.honorific_key === null
              ? {}
              : { honorificKey: entity.version.honorific_key }),
          },
        ];
      }),
    ),
    events: Object.fromEntries(
      ids((r) => r.events).map((id) => [id, { href: hrefs.event(number, id) }]),
    ),
    sources: Object.fromEntries(
      sources.map((source) => [
        source.source_id,
        { href: hrefs.source(number, source.source_id), title: source.title },
      ]),
    ),
    assets: Object.fromEntries(
      ids((r) => r.assets).map((id) => {
        const src = hrefs.asset(number, id);
        return [id, { src, srcset: `${src} 1x` }];
      }),
    ),
    honorifics: HONORIFIC_FORMS,
  };
}

/**
 * The HTML of each stored field, in order (`null` for an empty field). A document that no
 * longer parses, or a reference the release lacks, is a server error: publishing checked both.
 */
export async function renderStored(
  deps: PublicDeps,
  release: PublishedRelease,
  fields: readonly StoredRichText[],
): Promise<(string | null)[]> {
  const parsed = fields.map((stored) => {
    if (stored.doc === null) {
      return null;
    }
    const result = parseRichTextField(stored.field, {
      schemaVersion: stored.schemaVersion,
      doc: stored.doc,
    });
    if (!result.ok) {
      throw new RangeError(
        `A stored ${stored.field} text cannot be read: ${result.issues.map((issue) => issue.message).join('; ')}`,
      );
    }
    return { doc: result.value.doc, refs: refsSchema.parse(stored.refs ?? {}) };
  });
  const present = parsed.filter((item) => item !== null);
  if (present.length === 0) {
    return parsed.map(() => null);
  }
  const context = await contextOf(
    deps,
    release,
    present.map((item) => item.refs),
  );
  return parsed.map((item) => (item === null ? null : renderRichText(item.doc, context)));
}
