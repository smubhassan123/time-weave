import type { z } from 'zod';

import type { ContentsOrder, comparisonModeSchema } from './public-api';

/**
 * Where the pages of a release live, for links in published HTML and in client components.
 * Every path is pinned to a release number (plan 9.6), and the id, not the slug, names the item.
 * The path page arrives with M45; until then it answers 404.
 */

/** What a weave link carries: the lives in lane order and the display mode (plan 9.6). */
export interface ComparisonState {
  readonly entities: readonly string[];
  readonly mode: z.infer<typeof comparisonModeSchema>;
}

const root = (release: number) => `/r/${String(release)}`;

export const hrefs = {
  entity: (release: number, id: string) => `${root(release)}/lives/${id}`,
  /** The events of a life that have no date, drawn by their order alone. */
  undated: (release: number, lifeId: string) => `${root(release)}/lives/${lifeId}/undated`,
  event: (release: number, id: string) => `${root(release)}/events/${id}`,
  source: (release: number, id: string) => `${root(release)}/sources/${id}`,
  asset: (release: number, id: string) => `${root(release)}/assets/${id}`,
  /**
   * A life read event by event, opening at `eventId` when given, in the author's telling when
   * `order` says so (time order is the default and has no query).
   */
  lifeReading: (release: number, lifeId: string, eventId?: string, order: ContentsOrder = 'time') =>
    `${root(release)}/lives/${lifeId}/read${eventId === undefined ? '' : `/${eventId}`}${order === 'telling' ? '?order=telling' : ''}`,
  /** A reading path, opening at the step `itemId` when given. */
  path: (release: number, id: string, itemId?: string) =>
    `${root(release)}/paths/${id}${itemId === undefined ? '' : `/read/${itemId}`}`,
  /** The weave of these lives: the same parameter names as the comparison read. */
  comparison: (release: number, state: ComparisonState) =>
    `${root(release)}/weave?entities=${state.entities.join(',')}&mode=${state.mode}`,
} as const;
