import type { LinkRef } from '@/server/public/links';
import { MAX_SELECTED_ENTITIES, noticeParams } from '@/shared/model';

/** What Next.js gives a page for its query: a repeated parameter is a list. */
export type Query = Record<string, string | string[] | undefined>;

/** A page's address as a link: its pathname, then its query, with the notices of a redirect. */
export function addressOf(
  { pathname, query }: { pathname: string; query: Query },
  notices: Parameters<typeof noticeParams>[0] = {},
): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries({ ...query, ...noticeParams(notices) })) {
    for (const each of typeof value === 'string' ? [value] : (value ?? [])) {
      search.append(name, each);
    }
  }
  const text = search.toString();
  return text === '' ? pathname : `${pathname}?${text}`;
}

/** The lives `?entities=` names, by id or slug (a query with none is refused by the page's own schema). */
export function entityRefs(query: Query): LinkRef[] {
  const { entities } = query;
  return typeof entities === 'string'
    ? entities
        .split(',')
        .slice(0, MAX_SELECTED_ENTITIES)
        .map((ref) => ({ type: 'entity', ref }))
    : [];
}
