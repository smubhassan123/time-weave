import type { z } from 'zod';

import { releaseRoot } from './preview';
import type { comparisonModeSchema } from './primitives';
import type { ContentsOrder, WeaveBand } from './public-api';
import type { DisplayOverrides } from './reader-cookie';

/**
 * Where the pages of a release live, for links in published HTML and in client components.
 * Every path is pinned to a release number (plan 9.6), and the id, not the slug, names the item.
 */

/**
 * What a weave link carries (plan 9.6): the lives in lane order and the display mode, and
 * optionally where the view is: the window it first shows, the zoom level, the event the weave
 * opens at (`cursor=event:{id}`, or `cursor=date:{seconds}` / `date:{from}..{to}` from `date`
 * when no event is the cursor), whether only shared moments are drawn, the bands of passages
 * that are on, the event open in the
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
  /** The bands of passages that are on (`bands=revelation,hadith`); none when it is left out. */
  readonly bands?: readonly WeaveBand[];
  /** `list` shows the same lives as a table in time order (W10, M12); the default is the weave. */
  readonly view?: 'list';
  readonly open?: string;
  readonly as?: string;
}

/**
 * What a weave v2 address carries (M85): the lives, the period, and where the view is, with the
 * same names and meanings as the weave's (`view=list`, `shared=1`, `bands=`, `open=`, `as=`,
 * `cursor=event:{id}`). With no lives, period or years the address opens the landing.
 */
export interface WeavesV2State extends DisplayOverrides {
  readonly entities?: readonly string[];
  /** The period event the canvas is for. */
  readonly period?: string;
  /** A range of years, in words ("1 AH", "622 CE"), either side left out (M93). It has no period beside it. */
  readonly since?: string;
  readonly until?: string;
  /** Every event of the period or years, whoever took part (M94); it always shows the list. */
  readonly everyone?: true;
  readonly eventId?: string;
  readonly sharedOnly?: boolean;
  readonly bands?: readonly WeaveBand[];
  readonly view?: 'list';
  readonly open?: string;
  readonly as?: string;
}

/**
 * What the "Compare with…" page carries: the lives in view, the lives picked to weave in beside
 * them, the event read, and the zoom to keep.
 */
export interface CompareState {
  readonly entities: readonly string[];
  readonly picked?: readonly string[];
  readonly eventId?: string;
  readonly zoom?: number;
}

/** The query parameter that carries the words of a search to the page a result opens. */
export const HIGHLIGHT_PARAM = 'hl';

const root = releaseRoot;
const weavePath = (release: number) => `${root(release)}/weave`;
const comparePath = (release: number) => `${root(release)}/compare`;

/** The query part of a link: the parameters that are set, in the order given. */
const query = (params: readonly (readonly [string, string | undefined])[]) => {
  const set = params.flatMap(([name, value]) => (value === undefined ? [] : [`${name}=${value}`]));
  return set.length === 0 ? '' : `?${set.join('&')}`;
};

/** A reading page's address from its path up to `/read`: the event it opens at, the order and whose part leads. */
const lifeReadingAt = (
  base: string,
  eventId: string | undefined,
  order: ContentsOrder | undefined,
  as: string | undefined,
) =>
  `${base}${eventId === undefined ? '' : `/${eventId}`}${query([
    ['order', order],
    ['as', as],
  ])}`;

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
  /** The id of a listed source on the page that lists it; a citation links to `#` and this. */
  sourceAnchor: (id: string) => `source-${id}`,
  asset: (release: number, id: string) => `${root(release)}/assets/${id}`,
  /**
   * A life read event by event, opening at `eventId` when given, and read as the entity `as`
   * when given (an id, or `everyone`; the default is the life itself). Without `order` the page
   * opens in the author's telling when the life has one, else in time order; `order` names one.
   * This is reader v2 (M77), the default reader; `lifeReadingV1` is the older one, kept to fall
   * back on from v2's own link.
   */
  lifeReading: (
    release: number,
    lifeId: string,
    eventId?: string,
    order?: ContentsOrder,
    as?: string,
  ) => lifeReadingAt(`${root(release)}/v2/lives/${lifeId}/read`, eventId, order, as),
  /** The same reading in the older reader: the same arguments, at its own address. */
  lifeReadingV1: (
    release: number,
    lifeId: string,
    eventId?: string,
    order?: ContentsOrder,
    as?: string,
  ) => lifeReadingAt(`${root(release)}/lives/${lifeId}/read`, eventId, order, as),
  /** The Quran: every surah, with how many of its verses are tied to events. */
  quran: (release: number) => `${root(release)}/quran`,
  /** One surah's passages in ayah order. */
  surah: (release: number, surah: number) => `${root(release)}/quran/${String(surah)}`,
  /** The hadith collections the release has a passage of, with how many. */
  hadith: (release: number) => `${root(release)}/hadith`,
  /** One hadith collection's passages by number; `key` is the collection's key, such as `abu-dawud`. */
  hadithCollection: (release: number, key: string) => `${root(release)}/hadith/${key}`,
  /** One Quran passage or hadith with its events. */
  passage: (release: number, id: string) => `${root(release)}/passages/${id}`,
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
      ...(state.bands === undefined || state.bands.length === 0
        ? []
        : [`bands=${state.bands.join(',')}`]),
      ...(state.view === undefined ? [] : [`view=${state.view}`]),
      ...(state.open === undefined ? [] : [`open=${state.open}`]),
      ...(state.as === undefined ? [] : [`as=${state.as}`]),
      ...(state.dates === undefined ? [] : [`dates=${state.dates}`]),
      ...(state.ages === undefined ? [] : [`ages=${state.ages}`]),
    ].join('&')}`,
  /** The search page of a release, with what was searched for when there is something. */
  search: (release: number, text?: string) =>
    `${root(release)}/search${text === undefined ? '' : `?q=${encodeURIComponent(text)}`}`,
  /**
   * A page of a release opened with the words of a search (plan 10.10): the page draws the same
   * matches over its text, and Esc clears them.
   */
  highlighted: (href: string, text: string) =>
    `${href}${href.includes('?') ? '&' : '?'}${HIGHLIGHT_PARAM}=${encodeURIComponent(text)}`,
  /** The Weaves page, with the lives picked so far (the same `entities=` the weave itself reads). */
  weaves: (picked: readonly string[]) =>
    picked.length === 0 ? '/weaves' : `/weaves?entities=${picked.join(',')}`,
  /** Weave v2's page (M85), without its query. */
  weavesV2Path: '/weaves/v2',
  /**
   * Weave v2: the landing with no lives or period, else the canvas for them. `release` pins a
   * published release, and is left out when it is `null` (the current release).
   */
  weavesV2: (release: number | null, state: WeavesV2State = {}) =>
    `/weaves/v2${query([
      [
        'entities',
        state.entities === undefined || state.entities.length === 0
          ? undefined
          : state.entities.join(','),
      ],
      ['period', state.period],
      ['since', state.since === undefined ? undefined : encodeURIComponent(state.since)],
      ['until', state.until === undefined ? undefined : encodeURIComponent(state.until)],
      ['everyone', state.everyone === true ? '1' : undefined],
      ['open', state.open],
      ['as', state.as],
      ['cursor', state.eventId === undefined ? undefined : `event:${state.eventId}`],
      ['view', state.view],
      ['shared', state.sharedOnly === true ? '1' : undefined],
      [
        'bands',
        state.bands === undefined || state.bands.length === 0 ? undefined : state.bands.join(','),
      ],
      ['dates', state.dates],
      ['ages', state.ages],
      ['release', release === null ? undefined : String(release)],
    ])}`,
  /** "Compare with…": pick lives to weave in beside the ones in view. */
  compare: (release: number, state: CompareState) =>
    `${comparePath(release)}?${[
      `entities=${state.entities.join(',')}`,
      ...(state.picked === undefined || state.picked.length === 0
        ? []
        : [`with=${state.picked.join(',')}`]),
      ...(state.eventId === undefined ? [] : [`event=${state.eventId}`]),
      ...(state.zoom === undefined ? [] : [`zoom=${String(state.zoom)}`]),
    ].join('&')}`,
} as const;
