import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDates } from '@/shared/calendar';
import { collectionReadingName } from '@/shared/model';
import type {
  HadithView,
  PassageEntry,
  PassagePageView,
  PassageView,
  SurahView,
} from '@/shared/model';

import type { PublicDeps } from './deps';
import { getHadithCollection, getPassage, getSurah } from './passages';
import { extentOfTiming } from './views';

/**
 * The Quran and hadith pages' data (M55): the answers of the public read API
 * (`getSurah`, `getHadithCollection`, `getPassage`), with each event's dates worded in both
 * calendars. An event the release cannot place has no dates (`null`), never a midpoint.
 */

/** A passage with the title and the dates of each event it is tied to. */
export function viewOfPassage(entry: PassageEntry): PassageView {
  return {
    ...entry,
    events: entry.events.map(({ relation, note, event }) => ({
      relation,
      note,
      event: { id: event.id, title: event.title },
      dates: labelDates(extentOfTiming(event.timing)),
    })),
    era:
      entry.era === null
        ? null
        : {
            key: entry.era.key,
            name: entry.era.name,
            event:
              entry.era.event === null
                ? null
                : { id: entry.era.event.id, title: entry.era.event.title },
          },
  };
}

export async function getSurahView(
  deps: PublicDeps,
  release: PublishedRelease,
  surah: number,
): Promise<SurahView> {
  const found = await getSurah(deps, release, surah);
  return {
    release: found.release,
    surah: found.surah,
    passages: found.passages.map(viewOfPassage),
  };
}

export async function getHadithView(
  deps: PublicDeps,
  release: PublishedRelease,
  collection: string,
): Promise<HadithView> {
  const found = await getHadithCollection(deps, release, collection);
  return {
    release: found.release,
    collection: found.collection,
    passages: found.passages.map(viewOfPassage),
  };
}

export async function getPassageView(
  deps: PublicDeps,
  release: PublishedRelease,
  id: string,
): Promise<PassagePageView> {
  const { release: number, passage } = await getPassage(deps, release, id);
  const { source, noteHtml, noteSources, reference } = passage;
  const [collection] =
    reference.kind === 'hadith'
      ? await deps.repos.content.hadithCollections([reference.collectionKey])
      : [];
  return {
    release: number,
    collection:
      collection === undefined
        ? null
        : {
            key: collection.key,
            nameEn: collectionReadingName({ key: collection.key, nameEn: collection.name_en }),
            nameAr: collection.name_ar,
          },
    passage: { ...viewOfPassage(passage), source, noteHtml, noteSources },
  };
}
