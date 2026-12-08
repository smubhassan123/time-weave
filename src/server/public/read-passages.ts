import 'server-only';

import { cachePerDeploy } from '@/server/helpers/cache-per-deploy';
import type {
  HadithIndexResponse,
  HadithView,
  PassagePageView,
  QuranResponse,
  SurahView,
} from '@/shared/model';

import { pinnedRelease } from './deps';
import { orNull } from './or-null';
import { getHadithView, getPassageView, getSurahView } from './passage-views';
import { getHadithIndex, getQuran } from './passages';

/**
 * The Quran and hadith pages' data, kept per release. A published release never changes, so
 * there is nothing to purge: the release number is part of every key, and a new release has
 * new entries.
 */
const readQuran = cachePerDeploy(
  async (releaseNumber: number): Promise<QuranResponse> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getQuran(deps, release);
  },
  ['quran'],
);

const readHadithIndex = cachePerDeploy(
  async (releaseNumber: number): Promise<HadithIndexResponse> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getHadithIndex(deps, release);
  },
  ['hadith-index'],
);

const readSurah = cachePerDeploy(
  async (releaseNumber: number, surah: number): Promise<SurahView> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getSurahView(deps, release, surah);
  },
  ['surah'],
);

const readCollection = cachePerDeploy(
  async (releaseNumber: number, collection: string): Promise<HadithView> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getHadithView(deps, release, collection);
  },
  ['hadith-collection'],
);

const readPassage = cachePerDeploy(
  async (releaseNumber: number, id: string): Promise<PassagePageView> => {
    const { deps, release } = await pinnedRelease(releaseNumber);
    return getPassageView(deps, release, id);
  },
  ['passage'],
);

/** The answer, or `null` when the release, the surah, the collection, or the passage is not there (a 404). */
export const getQuranPage = (release: number): Promise<QuranResponse | null> =>
  orNull(() => readQuran(release));

export const getSurahPage = (release: number, surah: number): Promise<SurahView | null> =>
  orNull(() => readSurah(release, surah));

export const getHadithIndexPage = (release: number): Promise<HadithIndexResponse | null> =>
  orNull(() => readHadithIndex(release));

export const getHadithPage = (release: number, collection: string): Promise<HadithView | null> =>
  orNull(() => readCollection(release, collection));

export const getPassagePage = (release: number, id: string): Promise<PassagePageView | null> =>
  orNull(() => readPassage(release, id));
