import { LATEST_PATH } from '@/shared/model';

/** The public pages the shell links to. Change a path only here. */
export const publicRoutes = {
  home: '/',
  lives: '/lives',
  weaves: '/weaves',
  howDatesWork: '/how-dates-work',
  search: '/search',
  /** The Qur’an of the release that is live now (`/latest/…` redirects to it). */
  quran: `${LATEST_PATH}/quran`,
  sourcesAndMethod: '/sources-and-method',
  privacy: '/privacy',
} as const;
