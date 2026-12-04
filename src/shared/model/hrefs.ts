import type { z } from 'zod';

import type { comparisonModeSchema } from './primitives';
import type { ContentsOrder } from './public-api';
import type { DisplayOverrides } from './reader-cookie';

/**
 * Where the pages of a release live, for links in published HTML and in client components.
 * Every path is pinned to a release number (plan 9.6), and the id, not the slug, names the item.
 * The path page arrives with M45; until then it answers 404.
 */

/**
 * What a weave link carries (plan 9.6): the lives in lane order and the display mode, and
 * optionally where the view is: the window it first shows, the zoom level, the event the weave
 * opens at (`cursor=event:{id}`, or `cursor=date:{seconds}` / `date:{from}..{to}` from `date`
 * when no event is the cursor), whether only shared moments are drawn, the event open in the
 * pane (`open={id}`) with the entity it is read as (`as=`, an id or `everyone`), and the
 * display choices (`dates`, `ages`) the link was shared with.
 */
export interface ComparisonState extends DisplayOverrides {
  readonly entities: readonly string[];
  readonly mode: z.infer<typeof comparisonModeSchema>;
  readonly from?: string;
  readonly to?: string;
  readonly zoom?: number;
  readonly eventId?: string;
  /** The moment at the reading line, as `cursor=date:` writes it; an event cursor wins over it. */
  readonly date?: string;
  readonly sharedOnly?: boolean;
  readonly open?: string;
  readonly as?: string;
}

/** What the "Compare with…" page carries: the lives in view, the event read, and the zoom to keep. */
export interface CompareState {
  readonly entities: readonly string[];
  readonly eventId?: string;
  readonly zoom?: number;
}

const root = (release: number) => `/r/${String(release)}`;
const weavePath = (release: number) => `${root(release)}/weave`;
const comparePath = (release: number) => `${root(release)}/compare`;

/** The query part of a link: the parameters that are set, in the order given. */
const query = (params: readonly (readonly [string, string | undefined])[]) => {
  const set = params.flatMap(([name, value]) => (value === undefined ? [] : [`${name}=${value}`]));
  return set.length === 0 ? '' : `?${set.join('&')}`;
};

export const hrefs = {
  entity: (release: number, id: string) => `${root(release)}/lives/${id}`,
  /** The events of a life that have no date, drawn by their order alone. */
  undated: (release: number, lifeId: string) => `${root(release)}/lives/${lifeId}/undated`,
  /** An event on its own, read as the entity `as` when given (an id, or `everyone`). */
  event: (release: number, id: string, as?: string) =>
    `${root(release)}/events/${id}${query([['as', as]])}`,
  /** Everyone in an event, with the life in view when there is one. */
  eventPeople: (release: number, id: string, lifeId?: string) =>
    `${root(release)}/events/${id}/people${query([['life', lifeId]])}`,
  source: (release: number, id: string) => `${root(release)}/sources/${id}`,
  asset: (release: number, id: string) => `${root(release)}/assets/${id}`,
  /**
   * A life read event by event, opening at `eventId` when given, in the author's telling when
   * `order` says so (time order is the default and has no query), and read as the entity `as`
   * when given (an id, or `everyone`; the default is the life itself).
   */
  lifeReading: (
    release: number,
    lifeId: string,
    eventId?: string,
    order: ContentsOrder = 'time',
    as?: string,
  ) =>
    `${root(release)}/lives/${lifeId}/read${eventId === undefined ? '' : `/${eventId}`}${query([
      ['order', order === 'telling' ? order : undefined],
      ['as', as],
    ])}`,
  /** A reading path, opening at the step `itemId` when given. */
  path: (release: number, id: string, itemId?: string) =>
    `${root(release)}/paths/${id}${itemId === undefined ? '' : `/read/${itemId}`}`,
  /** The weave page and "Compare with…", without their query. */
  weavePath,
  comparePath,
  /** The weave of these lives: the same parameter names as the comparison read. */
  comparison: (release: number, state: ComparisonState) =>
    `${weavePath(release)}?${[
      `entities=${state.entities.join(',')}`,
      `mode=${state.mode}`,
      ...(state.from === undefined ? [] : [`from=${state.from}`]),
      ...(state.to === undefined ? [] : [`to=${state.to}`]),
      ...(state.zoom === undefined ? [] : [`zoom=${String(state.zoom)}`]),
      ...(state.eventId !== undefined
        ? [`cursor=event:${state.eventId}`]
        : state.date === undefined
          ? []
          : [`cursor=date:${state.date}`]),
      ...(state.sharedOnly === true ? ['shared=1'] : []),
      ...(state.open === undefined ? [] : [`open=${state.open}`]),
      ...(state.as === undefined ? [] : [`as=${state.as}`]),
      ...(state.dates === undefined ? [] : [`dates=${state.dates}`]),
      ...(state.ages === undefined ? [] : [`ages=${state.ages}`]),
    ].join('&')}`,
  /** "Compare with…": pick lives to weave in beside the ones in view. */
  compare: (release: number, state: CompareState) =>
    `${comparePath(release)}?${[
      `entities=${state.entities.join(',')}`,
      ...(state.eventId === undefined ? [] : [`event=${state.eventId}`]),
      ...(state.zoom === undefined ? [] : [`zoom=${String(state.zoom)}`]),
    ].join('&')}`,
} as const;
