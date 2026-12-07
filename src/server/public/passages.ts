import 'server-only';

import { cutAtWord } from '@/server/helpers/cut-at-word';
import { AppError } from '@/server/http';
import { passageReferenceOf } from '@/server/repo/passages';
import type {
  CollectionNames,
  ReleasedPassage,
  ReleasedPassageLink,
} from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { starterEras } from '@/shared/conventions';
import { compareText } from '@/shared/helpers';
import {
  QURAN_SURAHS,
  collectionReadingName,
  comparePassageReferences,
  formatReference,
  passageEraKeySchema,
  passageKindSchema,
  passageRelationSchema,
  readingCollections,
  readingReference,
  surahOf,
} from '@/shared/model';
import type {
  EventPassage,
  EventSummary,
  HadithIndexResponse,
  HadithResponse,
  PassageEntry,
  PassageEvent,
  PassageReference,
  PassageResponse,
  QuranResponse,
  SurahResponse,
  SurahSummary,
} from '@/shared/model';

import type { PublicDeps } from './deps';
import { compareInTime, isUnplaced, timeKeyOf } from './extent';
import { renderStored } from './rich-text';
import { listedSources } from './sources';
import { summariesOf } from './views';

/**
 * The Quran and hadith reads (M53, plan 9.5): the surahs, a surah's passages, a hadith
 * collection's, and one passage; and the passages an event page lists. A passage has no date of
 * its own: it takes its time from the events it is linked to, each with its resolved timing, in
 * time order with the undated ones last (never given a midpoint). A passage placed only in an
 * era says so, with the era's event when the release has it.
 */

/** How much of a translation an event's page shows beside the reference. */
export const SHORT_TRANSLATION_LENGTH = 160;

export const referenceOf = (passage: ReleasedPassage): PassageReference => {
  const reference = passageReferenceOf(passage);
  if (typeof reference === 'string') {
    throw new RangeError(`Passage ${passage.passage_id} cannot be read: ${reference}`);
  }
  return reference;
};

/** The English names of the collections the passages are from, to write their references with. */
export async function collectionsOf(
  deps: PublicDeps,
  passages: readonly ReleasedPassage[],
): Promise<readonly CollectionNames[]> {
  return deps.repos.content.hadithCollections(
    passages.flatMap((passage) =>
      passage.collection_key === null ? [] : [passage.collection_key],
    ),
  );
}

const namedCollections = (collections: readonly CollectionNames[]) =>
  collections.map((collection) => ({ key: collection.key, nameEn: collection.name_en }));

/** A reference as the weave and the passage lists write it: "33:9-10", "Bukhārī 3041". */
export const referenceText = (
  reference: PassageReference,
  collections: readonly CollectionNames[],
) => formatReference(reference, readingCollections(namedCollections(collections)));

/** A reference as an event page and a search result write it: "Qurʾān 8:9 · al-Anfāl", "Bukhārī 3992". */
export const readingReferenceText = (
  reference: PassageReference,
  collections: readonly CollectionNames[],
) => readingReference(reference, namedCollections(collections));

/** The era events the release has, by era key: the period event whose slug is the key. */
export async function eraEventsOf(
  deps: PublicDeps,
  release: PublishedRelease,
  keys: readonly string[],
): Promise<Map<string, string>> {
  const found = await Promise.all(
    [...new Set(keys)].map(
      async (key) => [key, await deps.repos.links.trail(release, 'event', { slug: key })] as const,
    ),
  );
  return new Map(
    found.flatMap(([key, trail]) => {
      const pinned = trail?.pinned;
      return pinned === undefined || pinned === null ? [] : [[key, pinned] as const];
    }),
  );
}

/**
 * Passages as a page shows them, with their events in time order. The events of every passage
 * are read together, once.
 */
async function entriesOf(
  deps: PublicDeps,
  release: PublishedRelease,
  passages: readonly ReleasedPassage[],
): Promise<PassageEntry[]> {
  const { content, timing } = deps.repos;
  const links = await content.passageLinks(release, {
    passageIds: passages.map((passage) => passage.passage_id),
  });
  const eraKeys = passages.flatMap((passage) =>
    passage.era_key === null ? [] : [passage.era_key],
  );
  const [collections, eraEvents] = await Promise.all([
    collectionsOf(deps, passages),
    eraEventsOf(deps, release, eraKeys),
  ]);
  const eventIds = [...new Set([...links.map((link) => link.event_id), ...eraEvents.values()])];
  const resolved = await timing.resolved(release, eventIds);
  const summaries = new Map(
    (await summariesOf(deps, release, resolved)).map((summary) => [summary.id, summary]),
  );
  const resolvedBy = new Map(resolved.map((event) => [event.eventId, event]));

  /** Time order: the events the release can place by earliest bound, then the undated, each by event id. */
  const inTime = (a: ReleasedPassageLink, b: ReleasedPassageLink): number => {
    const [first, second] = [a, b].map((link) => resolvedBy.get(link.event_id));
    if (first === undefined || second === undefined) {
      return compareText(a.event_id, b.event_id);
    }
    return (
      Number(isUnplaced(first)) - Number(isUnplaced(second)) ||
      compareInTime(timeKeyOf(first), timeKeyOf(second)) ||
      compareText(a.relation, b.relation)
    );
  };

  return passages.map((passage): PassageEntry => {
    const reference = referenceOf(passage);
    const events = links
      .filter((link) => link.passage_id === passage.passage_id)
      .sort(inTime)
      .flatMap((link): PassageEvent[] => {
        const event = summaries.get(link.event_id);
        return event === undefined
          ? []
          : [{ relation: passageRelationSchema.parse(link.relation), note: link.note, event }];
      });
    const eraKey = passage.era_key === null ? null : passageEraKeySchema.parse(passage.era_key);
    const eraEventId = eraKey === null ? undefined : eraEvents.get(eraKey);
    const eraEvent: EventSummary | undefined =
      eraEventId === undefined ? undefined : summaries.get(eraEventId);
    return {
      id: passage.passage_id,
      slug: passage.slug,
      kind: passageKindSchema.parse(passage.kind),
      reference,
      referenceText: referenceText(reference, collections),
      arabic: passage.arabic,
      transliteration: passage.transliteration,
      translation: passage.translation,
      events,
      era:
        eraKey === null
          ? null
          : {
              key: eraKey,
              name: starterEras.find((era) => era.key === eraKey)?.name ?? eraKey,
              event: eraEvent?.displayClass === 'period' ? eraEvent : null,
            },
    };
  });
}

const byReference = (a: PassageEntry, b: PassageEntry): number =>
  comparePassageReferences(a.reference, b.reference) || compareText(a.id, b.id);

const surahSummary = (surah: number, passageCount: number): SurahSummary => {
  const found = surahOf(surah);
  if (found === undefined) {
    throw new RangeError(`${String(surah)} is not a surah`);
  }
  const { number, nameAr, readingName, ayahCount, revelation } = found;
  return { number, nameAr, nameEn: readingName, ayahCount, revelation, passageCount };
};

/** `GET /r/{release}/quran`: the 114 surahs, each with the number of passages the release has of it. */
export async function getQuran(
  deps: PublicDeps,
  release: PublishedRelease,
): Promise<QuranResponse> {
  const counts = await deps.repos.content.surahCounts(release);
  return {
    release: release.number,
    surahs: QURAN_SURAHS.map((surah) => surahSummary(surah.number, counts.get(surah.number) ?? 0)),
  };
}

/**
 * `GET /r/{release}/quran/{surah}`: the surah's passages in ayah order (first ayah, then last),
 * each with its events or its era. A surah the release has no passage of is an empty list; a
 * number that is not a surah is a 404.
 */
export async function getSurah(
  deps: PublicDeps,
  release: PublishedRelease,
  surah: number,
): Promise<SurahResponse> {
  if (surahOf(surah) === undefined) {
    throw new AppError('not_found', 'That surah does not exist.');
  }
  const found = await deps.repos.content.releasedPassages(release, { kind: 'quran', surah });
  const passages = (await entriesOf(deps, release, found)).sort(byReference);
  return {
    release: release.number,
    surah: surahSummary(surah, passages.length),
    passages,
  };
}

/**
 * `GET /r/{release}/hadith`: the collections the release has a passage of, by the name a reader
 * sees, each with how many. A collection with none is not listed (its own page is a 404).
 */
export async function getHadithIndex(
  deps: PublicDeps,
  release: PublishedRelease,
): Promise<HadithIndexResponse> {
  const found = await deps.repos.content.releasedPassages(release, { kind: 'hadith' });
  const collections = await collectionsOf(deps, found);
  return {
    release: release.number,
    collections: collections
      .map((collection) => ({
        key: collection.key,
        nameEn: collectionReadingName({ key: collection.key, nameEn: collection.name_en }),
        nameAr: collection.name_ar,
        passageCount: found.filter((passage) => passage.collection_key === collection.key).length,
      }))
      .filter(({ passageCount }) => passageCount > 0)
      .sort((a, b) => compareText(a.nameEn, b.nameEn) || compareText(a.key, b.key)),
  };
}

/**
 * `GET /r/{release}/hadith/{collection}`: the collection's passages by hadith number. A
 * collection the release has no passage of is a 404; `getHadithIndex` lists the ones it has.
 */
export async function getHadithCollection(
  deps: PublicDeps,
  release: PublishedRelease,
  key: string,
): Promise<HadithResponse> {
  const found = await deps.repos.content.releasedPassages(release, {
    kind: 'hadith',
    collectionKey: key,
  });
  const [collection] = found.length === 0 ? [] : await collectionsOf(deps, found);
  if (collection === undefined) {
    throw new AppError('not_found', 'That hadith collection is not in this release.');
  }
  return {
    release: release.number,
    collection: {
      key,
      nameEn: collectionReadingName({ key, nameEn: collection.name_en }),
      nameAr: collection.name_ar,
    },
    passages: (await entriesOf(deps, release, found)).sort(byReference),
  };
}

/** `GET /r/{release}/passages/{id}`: one passage with its source, its note, and its events in time order. */
export async function getPassage(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<PassageResponse> {
  const { content } = deps.repos;
  const [found] = await content.releasedPassages(release, { ids: [id] });
  if (found === undefined) {
    throw new AppError('not_found', 'That passage is not in this release.');
  }
  const [[entry], stored, own] = await Promise.all([
    entriesOf(deps, release, [found]),
    content.passageNote(id, found.revision),
    found.source_id === null ? [] : content.sources(release, [found.source_id]),
  ]);
  if (entry === undefined || stored === null) {
    throw new RangeError(`Passage ${id} has no revision ${String(found.revision)}`);
  }
  const [noteHtml] = await renderStored(deps, release, [
    {
      field: 'passage',
      doc: stored.note,
      schemaVersion: stored.note_schema_version,
      refs: stored.note_refs,
    },
  ]);
  // The passage's own source leads, then the sources its note cites that it does not name.
  const listed = await listedSources(
    deps,
    release,
    own.map((record) => ({ ...record, citation_locator: null })),
    [stored.note_refs],
  );
  return {
    release: release.number,
    passage: {
      ...entry,
      source: own.length === 0 ? null : (listed[0] ?? null),
      noteHtml: noteHtml ?? null,
      noteSources: own.length === 0 ? listed : listed.slice(1),
    },
  };
}

/**
 * The passages an event is tied to, for its page: the Quran in ayah order, then hadith, each
 * with how it is tied to the event and the start of its translation.
 */
export async function passagesOfEvent(
  deps: PublicDeps,
  release: PublishedRelease,
  eventId: string,
): Promise<EventPassage[]> {
  const { content } = deps.repos;
  const links = await content.passageLinks(release, { eventIds: [eventId] });
  const passages = await content.releasedPassages(release, {
    ids: [...new Set(links.map((link) => link.passage_id))],
  });
  const collections = await collectionsOf(deps, passages);
  return links
    .flatMap((link) => {
      const passage = passages.find((candidate) => candidate.passage_id === link.passage_id);
      if (passage === undefined) {
        return [];
      }
      const reference = referenceOf(passage);
      return [
        {
          reference,
          item: {
            id: passage.passage_id,
            kind: passageKindSchema.parse(passage.kind),
            reference: readingReferenceText(reference, collections),
            relation: passageRelationSchema.parse(link.relation),
            translation: cutAtWord(passage.translation, SHORT_TRANSLATION_LENGTH),
          },
        },
      ];
    })
    .sort(
      (a, b) =>
        comparePassageReferences(a.reference, b.reference) ||
        compareText(a.item.relation, b.item.relation),
    )
    .map(({ item }) => item);
}
