import { LATEST_PATH, PREVIEW_PATH, hrefs } from '@/shared/model';

/** What a release's pages begin with: `/r/{n}`, or the author's preview (M70), which the browser shows under `/author`. */
const RELEASE = String.raw`(?:/r/[^/?#]+|${PREVIEW_PATH})`;

/** The public pages the shell links to. Change a path only here. */
export const publicRoutes = {
  home: '/',
  lives: '/lives',
  /** Weave v2 (M85), the default; the older Weaves page is `hrefs.weaves`. */
  weaves: hrefs.weavesV2Path,
  howDatesWork: '/how-dates-work',
  search: '/search',
  /** The Qur’an of the release that is live now (`/latest/…` redirects to it). */
  quran: `${LATEST_PATH}/quran`,
  /** The hadith collections of the release that is live now. */
  hadith: `${LATEST_PATH}/hadith`,
  sourcesAndMethod: '/sources-and-method',
  privacy: '/privacy',
} as const;

/**
 * The pages that fill the window under their own toolbar, with no site header or footer: the
 * weave canvas and its list (`/r/{n}/weave`, W3 and M5). Every other page keeps the shell.
 */
export function isFullScreenRoute(pathname: string | null): boolean {
  return pathname !== null && new RegExp(`^${RELEASE}/weave/?(?:[?#].*)?$`).test(pathname);
}

/**
 * The pages of a life being read (`/r/{n}/lives/{id}/read`, W2 and M2). They have a bar of their
 * own that holds the way home, so the shell leaves out the site header and, on a phone, the tab
 * bar, which the reading bar's ‹ Contents › takes the place of.
 */
export function isReadingRoute(pathname: string | null): boolean {
  return (
    pathname !== null &&
    new RegExp(`^${RELEASE}/lives/[^/?#]+/read(?:/[^/?#]+)?/?(?:[?#].*)?$`).test(pathname)
  );
}

/**
 * The pages of a life being read in reader v2 (`/r/{n}/v2/lives/{id}/read`, M77), in a release
 * and in the author's preview. Unlike {@link isReadingRoute} they keep the site header, but on a
 * phone the reading bar (M104) takes the place of the tab bar, which the shell leaves out there.
 */
export function isReaderV2Route(pathname: string | null): boolean {
  return (
    pathname !== null &&
    new RegExp(`^${RELEASE}/v2/lives/[^/?#]+/read(?:/[^/?#]+)?/?(?:[?#].*)?$`).test(pathname)
  );
}

/**
 * The pages of a reading path being read (`/r/{n}/paths/{id}/read/{step}`, W2 and M3). On a phone
 * they have the same bar as a life (M69), so the shell leaves out the site header and the tab bar
 * there; on a wider screen the path's bar has no way home of its own, so the header stays.
 */
export function isReadingPathRoute(pathname: string | null): boolean {
  return (
    pathname !== null &&
    new RegExp(`^${RELEASE}/paths/[^/?#]+/read(?:/[^/?#]+)?/?(?:[?#].*)?$`).test(pathname)
  );
}

/** The author's preview (M70): `/author/preview` and every page below it, as the browser shows them. */
export function isPreviewRoute(pathname: string | null): boolean {
  return pathname !== null && new RegExp(`^${PREVIEW_PATH}(?:[/?#]|$)`).test(pathname);
}

/**
 * The pages the bottom bar's More tab lists (M103), which make it the current tab: the Qur'an and
 * the hadith of any release (or `/latest`), How dates work, Sources and method, and Privacy.
 */
export function isMoreRoute(pathname: string | null): boolean {
  if (pathname === null) {
    return false;
  }
  const own = [publicRoutes.howDatesWork, publicRoutes.sourcesAndMethod, publicRoutes.privacy];
  return (
    own.some((route) => pathname === route || pathname.startsWith(`${route}/`)) ||
    new RegExp(`^(?:${RELEASE}|${LATEST_PATH})/(?:quran|hadith)(?:/|$)`).test(pathname)
  );
}
