import 'server-only';

import { z } from 'zod';

import type {
  CollectionNames,
  EntityRecord,
  EventDetail,
  PlaceRecord,
  ReleasedPassage,
  ReleasedPath,
} from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import { lookupEntryOfVersion, searchTextOf, HONORIFIC_FORMS } from '@/server/rich-text-lookup';
import { labelDates } from '@/shared/calendar';
import { entityNamesV1Schema, personNameParts } from '@/shared/conventions';
import {
  bestMatch,
  deriveRichText,
  findMatches,
  groupOrder,
  parseRichTextField,
  rankSearchDocuments,
  searchWords,
  snippetOf,
} from '@/shared/editor';
import type { MatchLevel, SearchGroup } from '@/shared/editor';
import { normalizeSearchText, startsWord } from '@/shared/helpers';
import { hrefs, surahOf, weaveHref } from '@/shared/model';
import type { SearchGroupKey, SearchResponse, SearchResult } from '@/shared/model';
import type { Json } from '@/shared/types';

import type { PublicDeps } from './deps';
import { collectionsOf, readingReferenceText, referenceOf } from './passages';
import { extentOfTiming, lifespanOf, namesOf } from './views';

/** The key of the answer that holds the results of each group of documents. */
const KEY_OF: Record<SearchGroup, SearchGroupKey> = {
  entity: 'lives',
  event: 'events',
  place: 'places',
  reading_path: 'paths',
  passage: 'passages',
};

/** The lives an event's "Show in weave" puts side by side: the first ones of its cast. */
const WEAVE_LIVES = 4;

/** A stored story or About: what `deriveRichText` reads, and the ids it says it mentions. */
interface Story {
  readonly field: 'story' | 'about';
  readonly summary: string | null;
  readonly body: Json | null;
  readonly schemaVersion: number | null;
  readonly refs: Json | null;
}

const mentionedSchema = z.object({ entities: z.array(z.string()).default([]) });
const mentionedIds = (story: Story): string[] => {
  const refs = mentionedSchema.safeParse(story.refs ?? {});
  return refs.success && story.body !== null ? refs.data.entities : [];
};

/** A person a text mentions: the name it is shown under, and every name it can be found by. */
interface Mentioned {
  readonly name: string;
  readonly search: string;
  readonly lookup: ReturnType<typeof lookupEntryOfVersion>;
}

/** The original text the index was built from: the summary, then the story with its mentions as names. */
function textOf(story: Story, mentioned: ReadonlyMap<string, Mentioned>): string {
  const parsed =
    story.body === null
      ? null
      : parseRichTextField(story.field, { schemaVersion: story.schemaVersion, doc: story.body });
  if (parsed !== null && !parsed.ok) {
    throw new RangeError(
      `A stored story cannot be read: ${parsed.issues.map((issue) => issue.message).join('; ')}`,
    );
  }
  const body =
    parsed === null
      ? ''
      : deriveRichText(parsed.value.doc, {
          entities: Object.fromEntries([...mentioned].map(([id, { lookup }]) => [id, lookup])),
          honorifics: HONORIFIC_FORMS,
        }).text;
  return [story.summary ?? '', body].join(' ').replace(/\s+/gu, ' ').trim();
}

/** Whether a text of names has every word of the query at the start of one of its words. */
const hasWords = (text: string, words: readonly string[]) =>
  words.every((word) => startsWord(text, word));

/** The form of the name, other than the label, that has every word: what to say was matched. */
function matchedName(label: string, forms: readonly (string | null)[], words: readonly string[]) {
  if (hasWords(normalizeSearchText(label), words)) {
    return null;
  }
  return (
    forms.find(
      (form): form is string => form !== null && hasWords(normalizeSearchText(form), words),
    ) ?? null
  );
}

/**
 * What the result says of the text: the original words around the match, or, when the text has
 * no such words and was found through the name of a person it mentions ("siddiq" finds a text
 * that names Abu Bakr in Arabic script), that person.
 */
function textMatch(
  story: Story,
  mentioned: ReadonlyMap<string, Mentioned>,
  query: string,
  level: MatchLevel,
) {
  const text = textOf(story, mentioned);
  const ranges = findMatches(text, query);
  if (ranges.length > 0) {
    return { snippet: snippetOf(text, ranges), mentions: null };
  }
  const words = searchWords(query);
  const by = mentionedIds(story)
    .map((id) => mentioned.get(id))
    .find((person) => person !== undefined && hasWords(person.search, words));
  return {
    snippet: level === 'text' && text !== '' ? snippetOf(text, []) : [],
    mentions: level === 'text' ? (by?.name ?? null) : null,
  };
}

/**
 * `GET /r/{release}/search?q=` (plan 6.7, 11.2, 10.10): what the release's search documents
 * answer to a text, in lives, events, places, reading paths, and passages. The documents were built at
 * publish from every name form and alias, and from each story with the names of the people it
 * mentions, so "siddiq" finds Abu Bakr, an event that names him only in Arabic script, and a
 * path about him. The database only narrows the rows by the words; the order is
 * `rankSearchDocuments`'s. Snippets are the original text around the match, from the stories as
 * the release pins them. A result's links carry the text (`hl`), so the page it opens draws the
 * same matches.
 */
export async function getSearch(
  deps: PublicDeps,
  release: PublishedRelease,
  text: string,
): Promise<SearchResponse> {
  const { content } = deps.repos;
  const number = release.number;
  const found = rankSearchDocuments(
    await content.searchDocuments(release, searchWords(text)),
    text,
  );
  const best = bestMatch(found);
  const open = (href: string) => hrefs.highlighted(href, text);
  const words = searchWords(text);

  const [entities, events, places, paths, passages] = await Promise.all([
    content.entities(
      release,
      found.entity.map(({ document }) => document.id),
    ),
    Promise.all(found.event.map(({ document }) => content.eventDetail(release, document.id))),
    content.places(
      release,
      found.place.map(({ document }) => document.id),
    ),
    found.reading_path.length === 0 ? [] : content.releasedPaths(release),
    content.releasedPassages(release, { ids: found.passage.map(({ document }) => document.id) }),
  ]);
  const collections = await collectionsOf(deps, passages);
  const eventDetails = events.filter((event): event is EventDetail => event !== null);

  // The years of every life and the dates of every event, in one read.
  const resolved = new Map(
    (
      await deps.repos.timing.resolved(release, [
        ...entities.map((entity) => entity.lifespan_event_id),
        ...eventDetails.map((event) => event.event_id),
      ])
    ).map((timing) => [timing.eventId, timing]),
  );

  // The people the stories mention, read once for every result.
  const stories = [
    ...entities.map((entity) => storyOfEntity(entity)),
    ...eventDetails.map((event) => storyOfEvent(event)),
  ];
  const mentioned = new Map<string, Mentioned>(
    (await content.entities(release, [...new Set(stories.flatMap(mentionedIds))])).map((entity) => {
      const lookup = lookupEntryOfVersion(entity.version);
      return [
        entity.id,
        { name: entity.version.display_name, search: searchTextOf(lookup.aliases), lookup },
      ];
    }),
  );

  const lives = found.entity.flatMap(({ document, level }): SearchResult[] => {
    const entity = entities.find((candidate) => candidate.id === document.id);
    if (entity === undefined) {
      return [];
    }
    const lifespan = resolved.get(entity.lifespan_event_id);
    const matched = matchedName(
      document.label,
      lookupEntryOfVersion(entity.version).aliases,
      words,
    );
    const names = entityNamesV1Schema.safeParse(entity.version.names);
    const { entityType, honorificKey, avatarKey } = namesOf(entity);
    return [
      {
        id: entity.id,
        label: document.label,
        level,
        entityType,
        honorificKey,
        avatarKey,
        size: null,
        dates: lifespanOf(lifespan?.start, lifespan?.end, entity.version.is_ongoing),
        matchedName: matched,
        matchedPart:
          matched === null || !names.success
            ? null
            : (personNameParts.find((part) => names.data[part] === matched) ?? null),
        ...textMatch(storyOfEntity(entity), mentioned, text, level),
        steps: [
          { kind: 'read', href: open(hrefs.entity(number, entity.id)) },
          { kind: 'weave-in', href: weaveHref(number, { entities: [entity.id], mode: 'lanes' }) },
        ],
      },
    ];
  });

  const eventResults = await Promise.all(
    found.event.map(async ({ document, level }): Promise<SearchResult[]> => {
      const event = eventDetails.find((candidate) => candidate.event_id === document.id);
      if (event === undefined) {
        return [];
      }
      const cast = await content.participants(release, event.event_id, {
        limit: WEAVE_LIVES,
      });
      const lifeIds = [...new Set(cast.items.map((part) => part.entity_id))];
      const timing = resolved.get(event.event_id);
      return [
        {
          id: event.event_id,
          label: document.label,
          level,
          entityType: null,
          honorificKey: null,
          avatarKey: null,
          size: null,
          dates: timing === undefined ? null : labelDates(extentOfTiming(timing)),
          matchedName: matchedName(document.label, [event.title, event.title_ar], words),
          matchedPart: null,
          ...textMatch(storyOfEvent(event), mentioned, text, level),
          steps: [
            { kind: 'open', href: open(hrefs.event(number, event.event_id)) },
            ...(lifeIds.length === 0
              ? []
              : [
                  {
                    kind: 'show-in-weave' as const,
                    href: weaveHref(number, {
                      entities: lifeIds,
                      mode: 'lanes',
                      eventId: event.event_id,
                    }),
                  },
                ]),
          ],
        },
      ];
    }),
  );

  return {
    release: number,
    query: text,
    best: best === null ? null : { group: KEY_OF[best.group], id: best.id },
    order: groupOrder(found).map((group) => KEY_OF[group]),
    lives,
    events: eventResults.flat(),
    places: found.place.flatMap(({ document, level }): SearchResult[] => {
      const place = places.find((candidate) => candidate.place_id === document.id);
      return place === undefined
        ? []
        : [placeResult(place, words, level, hrefs.search(number, place.name))];
    }),
    paths: found.reading_path.flatMap(({ document, level }): SearchResult[] => {
      const path = paths.find((candidate) => candidate.path_id === document.id);
      return path === undefined
        ? []
        : [pathResult(path, text, level, open(hrefs.path(number, path.path_id)))];
    }),
    passages: found.passage.flatMap(({ document, level }): SearchResult[] => {
      const passage = passages.find((candidate) => candidate.passage_id === document.id);
      return passage === undefined
        ? []
        : [
            passageResult(
              passage,
              collections,
              text,
              level,
              open(hrefs.passage(number, passage.passage_id)),
            ),
          ];
    }),
  };
}

const storyOfEntity = ({ version }: EntityRecord): Story => ({
  field: 'about',
  summary: version.summary,
  body: version.about,
  schemaVersion: version.about_schema_version,
  refs: version.about_refs,
});

const storyOfEvent = (event: EventDetail): Story => ({
  field: 'story',
  summary: event.summary,
  body: event.body,
  schemaVersion: event.body_schema_version,
  refs: event.body_refs,
});

const placeResult = (
  place: PlaceRecord,
  words: readonly string[],
  level: MatchLevel,
  href: string,
): SearchResult => ({
  id: place.place_id,
  label: place.name,
  level,
  entityType: null,
  honorificKey: null,
  avatarKey: null,
  size: null,
  dates: null,
  matchedName: matchedName(place.name, [place.original_script_name], words),
  matchedPart: null,
  mentions: null,
  snippet: [],
  steps: [{ kind: 'find-events', href }],
});

/** A reading path's summary is all of its text the result can show (its step notes are not read). */
function pathResult(
  path: ReleasedPath,
  query: string,
  level: MatchLevel,
  href: string,
): SearchResult {
  const summary = path.summary ?? '';
  const ranges = findMatches(summary, query);
  return {
    id: path.path_id,
    label: path.title,
    level,
    entityType: null,
    honorificKey: null,
    avatarKey: null,
    size: path.items.length,
    dates: null,
    matchedName: null,
    matchedPart: null,
    mentions: null,
    snippet:
      ranges.length > 0 || (level === 'text' && summary !== '') ? snippetOf(summary, ranges) : [],
    steps: [{ kind: 'start', href }],
  };
}

/**
 * A passage is found by its reference, the name of its surah or collection, its Arabic, or its
 * translation. The result is the reference, with the first of those texts that has the words
 * (the translation when none does, as that is what a reader can read first), and the name of the
 * surah when that is what matched.
 */
function passageResult(
  passage: ReleasedPassage,
  collections: readonly CollectionNames[],
  query: string,
  level: MatchLevel,
  href: string,
): SearchResult {
  const reference = referenceOf(passage);
  const label = readingReferenceText(reference, collections);
  const surah = reference.kind === 'quran' ? surahOf(reference.surah) : undefined;
  const collection =
    reference.kind === 'hadith'
      ? collections.find((candidate) => candidate.key === reference.collectionKey)
      : undefined;
  const forms = [surah?.nameEn ?? null, surah?.nameAr ?? null, collection?.name_ar ?? null];
  const text =
    [passage.translation, passage.arabic, passage.transliteration ?? ''].find(
      (candidate) => findMatches(candidate, query).length > 0,
    ) ?? passage.translation;
  return {
    id: passage.passage_id,
    label,
    level,
    entityType: null,
    honorificKey: null,
    avatarKey: null,
    size: null,
    dates: null,
    matchedName: matchedName(label, forms, searchWords(query)),
    matchedPart: null,
    mentions: null,
    snippet: snippetOf(text, findMatches(text, query)),
    steps: [{ kind: 'open', href }],
  };
}
