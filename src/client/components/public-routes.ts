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

/**
 * The pages that fill the window under their own toolbar, with no site header or footer: the
 * weave canvas and its list (`/r/{n}/weave`, W3 and M5). Every other page keeps the shell.
 */
export function isFullScreenRoute(pathname: string | null): boolean {
  return pathname !== null && /^\/r\/[^/?#]+\/weave\/?(?:[?#].*)?$/.test(pathname);
}
