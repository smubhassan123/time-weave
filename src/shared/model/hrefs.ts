import type { z } from 'zod';

import type { comparisonModeSchema } from './public-api';

/**
 * Where the pages of a release live, for links in published HTML and in client components.
 * Every path is pinned to a release number (plan 9.6), and the id, not the slug, names the item.
 * The reading, path and weave pages arrive with M36, M45 and M38; until then they answer 404.
 */

/** What a weave link carries: the lives in lane order and the display mode (plan 9.6). */
export interface ComparisonState {
  readonly entities: readonly string[];
  readonly mode: z.infer<typeof comparisonModeSchema>;
}

const root = (release: number) => `/r/${String(release)}`;

export const hrefs = {
  entity: (release: number, id: string) => `${root(release)}/lives/${id}`,
  event: (release: number, id: string) => `${root(release)}/events/${id}`,
  source: (release: number, id: string) => `${root(release)}/sources/${id}`,
  asset: (release: number, id: string) => `${root(release)}/assets/${id}`,
  /** A life read event by event, opening at `eventId` when given. */
  lifeReading: (release: number, lifeId: string, eventId?: string) =>
    `${root(release)}/lives/${lifeId}/read${eventId === undefined ? '' : `/${eventId}`}`,
  /** A reading path, opening at the step `itemId` when given. */
  path: (release: number, id: string, itemId?: string) =>
    `${root(release)}/paths/${id}${itemId === undefined ? '' : `/read/${itemId}`}`,
  /** The weave of these lives: the same parameter names as the comparison read. */
  comparison: (release: number, state: ComparisonState) =>
    `${root(release)}/weave?entities=${state.entities.join(',')}&mode=${state.mode}`,
} as const;
