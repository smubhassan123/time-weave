import { z } from 'zod';

import { HIGHLIGHT_PARAM } from './hrefs';
import { idSchema } from './primitives';
import { displayOverridesSchema } from './reader-cookie';
import type { DisplayOverrides, DisplaySettings } from './reader-cookie';

/**
 * Shared links and old links (plan 9.1, 9.6, 7.7). A page's address is its state, so the link to
 * share is that address with two changes: which edition it names (a pinned link keeps `/r/{n}`,
 * an unpinned one goes through `/latest`), and the display choices it carries (`dates`, `ages`).
 * A redirect adds the notice parameters below, and a link to share never carries them.
 */

/** The unpinned form of a release path: `/latest/weave?…` opens `/r/{current}/weave?…`. */
export const LATEST_PATH = '/latest';

/** `/r/7/weave` is a release path; `/r/7` alone and `/lives` are not pages of an edition. */
const RELEASE_PATH = /^\/r\/[1-9][0-9]*(\/.*)?$/;

/** What `/latest/{…}` may be made of: ids, slugs, and the names of pages, never `.` or `%`. */
export const latestPathSchema = z.array(z.string().regex(/^[A-Za-z0-9_-]+$/)).min(1);

/** The release path an unpinned link stands for, with its query as it was written. */
export function latestAddress(
  rest: z.infer<typeof latestPathSchema>,
  search: string,
  release: number,
): string {
  return `/r/${String(release)}/${rest.join('/')}${search}`;
}

/** What a page shows its reader after an old link brought them here. */
export interface LinkNotice {
  /** The link named an edition that is retired, so the latest one is shown. */
  readonly edition: boolean;
  /** The link named an item that was merged into another one, which is shown. */
  readonly moved: {
    readonly from: string;
    readonly to: { readonly title: string; readonly href: string };
  } | null;
  /** The link named a period (weave v2) that the edition does not have, so it is left out. */
  readonly unknownPeriod?: true;
  /** The link named a period and years (weave v2), so only the period is shown. */
  readonly periodAndYears?: true;
  /** The years of the link (weave v2) are not years, or the first is after the last, so they are left out. */
  readonly unreadableYears?: true;
  /** The link asked for everyone's events (weave v2) with no period or years to list them in, so the weave is shown. */
  readonly everyoneNeedsWindow?: true;
}

/** The kinds of item that can be merged into another, which a notice then names (a passage cannot). */
export const MOVED_TYPES = ['entity', 'event', 'reading_path'] as const;
export type MovedType = (typeof MOVED_TYPES)[number];

/**
 * The notice parameters a redirect adds: `notice=edition`, and `moved=entity:{id}`,
 * `moved=event:{id}` or `moved=reading_path:{id}` with the id the link named. A bad value is ignored.
 */
export const noticeQuerySchema = z.object({
  notice: z.literal('edition').optional().catch(undefined),
  moved: z
    .string()
    .transform((value) => {
      const [type, id] = value.split(':');
      return { type, id };
    })
    .pipe(z.object({ type: z.enum(MOVED_TYPES), id: idSchema }))
    .optional()
    .catch(undefined),
});

export type NoticeQuery = z.infer<typeof noticeQuerySchema>;

/** The parameters of a redirect that explains itself (the inverse of `noticeQuerySchema`). */
export function noticeParams(notices: {
  readonly edition?: true;
  readonly moved?: { readonly type: MovedType; readonly id: string };
}): Record<string, string> {
  return {
    ...(notices.edition === true ? { notice: 'edition' } : {}),
    ...(notices.moved === undefined ? {} : { moved: `${notices.moved.type}:${notices.moved.id}` }),
  };
}

/** The display choices a link carries, read from its query (`?dates=ce&…`). */
export function displayOverridesOf(search: string): DisplayOverrides {
  return displayOverridesSchema.parse(Object.fromEntries(new URLSearchParams(search)));
}

/** An address (`/r/7/weave?entities=…#top`) as its path and the pairs of its query, untouched. */
function partsOf(address: string): { pathname: string; pairs: string[] } {
  const [withoutHash = ''] = address.split('#');
  const mark = withoutHash.indexOf('?');
  return {
    pathname: mark < 0 ? withoutHash : withoutHash.slice(0, mark),
    pairs: (mark < 0 ? '' : withoutHash.slice(mark + 1)).split('&').filter((pair) => pair !== ''),
  };
}

const without = (pairs: readonly string[], names: readonly string[]) =>
  pairs.filter((pair) => !names.includes(pair.split('=')[0] ?? ''));

/** The address without the named parameters; the rest is kept exactly as written. */
export function withoutParams(address: string, names: readonly string[]): string {
  const { pathname, pairs } = partsOf(address);
  const kept = without(pairs, names);
  return kept.length === 0 ? pathname : `${pathname}?${kept.join('&')}`;
}

/** The parameters that are the link's own business: they are replaced, never copied. */
const OWN_PARAMS = ['notice', 'moved', 'dates', 'ages', HIGHLIGHT_PARAM];

/**
 * The link to share for the page at `address` (its path and query, as the browser shows them).
 * The query is kept as it is, so the lives, zoom and everything else a page puts in its address
 * come along, and so do parameters added later. Notices and the words of a search (`hl`) are left
 * out, and `dates` and `ages` are the sharer's own. A release path is written as `/latest/…` unless the edition is pinned.
 */
export function shareLink(input: {
  readonly address: string;
  readonly pinned: boolean;
  readonly settings: Pick<DisplaySettings, 'dates' | 'ages'>;
}): string {
  const { pathname, pairs } = partsOf(input.address);
  const query = [
    ...without(pairs, OWN_PARAMS),
    `dates=${input.settings.dates}`,
    `ages=${input.settings.ages}`,
  ].join('&');
  const [, rest = ''] = RELEASE_PATH.exec(pathname) ?? [];
  const path = input.pinned || !RELEASE_PATH.test(pathname) ? pathname : `${LATEST_PATH}${rest}`;
  return `${path}?${query}`;
}
