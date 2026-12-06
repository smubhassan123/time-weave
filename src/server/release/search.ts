import 'server-only';

import type { NewReleaseSearchDocument } from '@/server/repo/releases';
import { lookupEntryOfVersion, searchTextOf } from '@/server/rich-text-lookup';
import { normalizeSearchText } from '@/shared/helpers';
import { surahOf } from '@/shared/model';

import type { Manifest } from './manifest';

type SearchDocument = Omit<NewReleaseSearchDocument, 'release_id'>;

/**
 * Plan 7.10 and ADR 0002: the search copies of a release (`release_search_documents`), rebuilt
 * from the items the release pins. A mention contributes the mentioned entity's names and
 * aliases as the release pins them, so an entity renamed since a text was saved is found under
 * its new name. The checks already guarantee that every mention leads to an entity in the
 * release, so the texts were derived with those same names.
 */
export function searchDocuments(manifest: Manifest): SearchDocument[] {
  const textsOf = new Map<string, string[]>();
  for (const { owner, derived } of manifest.texts) {
    const key = `${owner.type}:${owner.id}`;
    textsOf.set(key, [...(textsOf.get(key) ?? []), derived.search]);
  }
  const body = (type: string, id: string, summary: string | null): string =>
    normalizeSearchText([summary ?? '', ...(textsOf.get(`${type}:${id}`) ?? [])].join('\n'));

  return [
    ...manifest.entities.map(({ row, version }) => ({
      target_type: 'entity' as const,
      target_id: row.id,
      label: version.display_name,
      // The display name, aliases, and every form of the names payload.
      name_search: searchTextOf(lookupEntryOfVersion(version).aliases),
      body_search: body('entity', row.id, version.summary),
    })),
    ...manifest.events.map(({ row, version }) => ({
      target_type: 'event' as const,
      target_id: row.id,
      label: version.title,
      name_search: searchTextOf(
        version.title_ar === null ? [version.title] : [version.title, version.title_ar],
      ),
      body_search: body('event', row.id, version.summary),
    })),
    ...manifest.places.map(({ row, version }) => ({
      target_type: 'place' as const,
      target_id: row.id,
      label: version.name,
      name_search: searchTextOf(
        version.original_script_name === null
          ? [version.name]
          : [version.name, version.original_script_name],
      ),
      body_search: '',
    })),
    ...manifest.readingPaths.map(({ row, version }) => ({
      target_type: 'reading_path' as const,
      target_id: row.id,
      label: version.title,
      name_search: searchTextOf([version.title]),
      body_search: body('reading_path', row.id, version.summary),
    })),
    // A passage is found by its reference (and the name of its surah or collection), and by its
    // Arabic, its translation, and its note.
    ...manifest.passages.map(({ row, version, reference, label }) => {
      const surah = reference.kind === 'quran' ? surahOf(reference.surah) : undefined;
      const collection =
        reference.kind === 'hadith'
          ? manifest.collections.find((candidate) => candidate.key === reference.collectionKey)
          : undefined;
      const names = [label, surah?.nameEn, surah?.nameAr, collection?.name_ar];
      return {
        target_type: 'passage' as const,
        target_id: row.id,
        label,
        name_search: searchTextOf(names.flatMap((name) => (name ? [name] : []))),
        body_search: body(
          'passage',
          row.id,
          [version.arabic, version.transliteration ?? '', version.translation].join('\n'),
        ),
      };
    }),
  ];
}
