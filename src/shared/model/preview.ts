/**
 * The author's preview (M70) is one more release: the workspace as it stands, read through the
 * reader's own pages. It has the number `PREVIEW_RELEASE`, which no published release has (they
 * start at 1), and the path segment `preview`. The seam is these few names and the two roots
 * below: `hrefs` and the public API calls build every address from them, so nothing else
 * knows the preview exists.
 */

/** The number of the preview release in responses, links, and cache keys. */
export const PREVIEW_RELEASE = 0;

/** The `{release}` path segment of the preview, in `/r/{release}` and `/api/r/{release}`. */
export const PREVIEW_SEGMENT = 'preview';

/** Where the preview is opened: the author's area, outside the public proxy (rewritten to `/r/preview`). */
export const PREVIEW_PATH = '/author/preview';

/** The root of a release's pages: `/r/42`, or the preview's own address. */
export const releaseRoot = (release: number): string =>
  release === PREVIEW_RELEASE ? PREVIEW_PATH : `/r/${String(release)}`;

/** The root of a release's read API: `/api/r/42`, or the preview's own address. */
export const releaseApiRoot = (release: number): string =>
  release === PREVIEW_RELEASE ? `${PREVIEW_PATH}/api` : `/api/r/${String(release)}`;
