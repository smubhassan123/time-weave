import 'server-only';

/**
 * Where the pages of a release live, for the links inside published HTML. Every path is pinned
 * to a release number (plan 9.6), and the id, not the slug, names the item.
 */
export const hrefs = {
  entity: (release: number, id: string) => `/r/${String(release)}/lives/${id}`,
  event: (release: number, id: string) => `/r/${String(release)}/events/${id}`,
  source: (release: number, id: string) => `/r/${String(release)}/sources/${id}`,
  asset: (release: number, id: string) => `/r/${String(release)}/assets/${id}`,
} as const;
