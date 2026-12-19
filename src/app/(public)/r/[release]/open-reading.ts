import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { titled } from '@/client/components/page-title';
import { getLifeContents } from '@/server/public/read-life';
import type { ReadingContents } from '@/server/public/reading';
import { fillTemplate } from '@/shared/helpers';
import {
  EVERYONE,
  contentsOrderSchema,
  idSchema,
  openingPlace,
  readAsSchema,
  readingOrder,
  readingPlace,
  releaseParamSchema,
} from '@/shared/model';
import type { ContentsOrder, LinkNotice, ReadingPlace, hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { addressOf } from './link-address';
import type { Query } from './link-address';
import { openLink } from './open-link';

/**
 * What the two readers of a life, the current one and reader v2 (M77), do the same way before
 * they draw anything: open the link, choose the contents' order, find the event the page opens
 * at, and send an address that names none the life has to the event it opens at. Each page gives
 * its own address (`hrefs.lifeReading` or `hrefs.lifeReadingV1`), so every redirect and every
 * link stays in the reader it came from.
 */

/** A page's address for a release, a life and (when given) an event, in an order. */
type ReadingHref = typeof hrefs.lifeReading;

/** Used for the page title only: the page itself takes ids and slugs through `openLink`. */
const paramsSchema = z.object({
  release: releaseParamSchema,
  id: idSchema,
  /** `/read` opens the life at its start; `/read/{eventId}` at one of its events. */
  event: z.array(idSchema).max(1).optional(),
});

const querySchema = z.object({
  /** Without it, the author's telling when the life has one, else time order. */
  order: contentsOrderSchema.optional().catch(undefined),
  /** Whose part leads: an entity, or everyone. Without it, the life being read. */
  as: readAsSchema.optional().catch(undefined),
});

type Params = Promise<{ release: string; id: string; event?: string[] }>;

/**
 * The contents a reading page is read in. An address with no order opens the author's telling
 * when the life has one (a life with none is read in time order). A link to an event the telling
 * does not have, and no order, reads that event in time order: it is not sent to the telling's
 * first event.
 */
async function contentsOf(
  release: number,
  lifeId: string,
  order: ContentsOrder | undefined,
  eventId: string | undefined,
) {
  const contents = await getLifeContents(release, lifeId, order ?? 'telling');
  const tellingLacksEvent =
    order === undefined &&
    eventId !== undefined &&
    contents?.order === 'telling' &&
    readingPlace(readingOrder(contents), eventId) === null;
  return tellingLacksEvent ? getLifeContents(release, lifeId, 'time') : contents;
}

/**
 * A page title is the event and the life it is read in; the event is the one the page opens at,
 * which is the first of the life's when the address names none the life has.
 */
export async function readingMetadata({
  params,
  searchParams,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Promise<Query>;
}): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const contents = parsed.success
    ? await contentsOf(
        parsed.data.release,
        parsed.data.id,
        querySchema.parse(await searchParams).order,
        parsed.data.event?.[0],
      )
    : null;
  if (!parsed.success || contents === null) {
    return {};
  }
  const place = openingPlace(readingOrder(contents), parsed.data.event?.[0]);
  return titled(
    place?.current.title ?? contents.life.name,
    fillTemplate(strings.reading.pageTitle, { name: contents.life.name }),
  );
}

type Row = ReadingContents['items'][number];

export type OpenedReading =
  | { readonly kind: 'archived'; readonly title: string }
  /** A life with no events to read. */
  | { readonly kind: 'empty'; readonly title: string }
  | {
      readonly kind: 'open';
      readonly release: number;
      readonly lifeId: string;
      readonly notice: LinkNotice | null;
      readonly contents: ReadingContents;
      readonly place: ReadingPlace<Row>;
      /** What the address asked for, as the switch to the other reader keeps it. */
      readonly order: ContentsOrder | undefined;
      readonly as: string | undefined;
      /** Whose part leads: the entity, or `null` for everyone. */
      readonly perspective: string | null;
      /** The event's 1-based place in the life's time order, which is what "Continue reading" saves. */
      readonly progress: number;
    };

/**
 * `/lives/{id}/read/{event}` of either reader, up to the event being read. An address with no
 * event, or one the life does not have, redirects to the event it opens at, keeping the query.
 */
export async function openReading({
  params,
  searchParams,
  href,
  everyoneIsLife = false,
}: {
  params: Params;
  searchParams: Promise<Query>;
  href: ReadingHref;
  /** Reader v2 (M79) has no "everyone": `as=everyone` reads as the life, as an address with no `as` does. */
  everyoneIsLife?: boolean;
}): Promise<OpenedReading> {
  const { release: releaseParam, id: lifeRef, event } = await params;
  const query = await searchParams;
  const [eventRef, ...more] = event ?? [];
  if (more.length > 0) {
    notFound();
  }
  const link = await openLink({
    release: releaseParam,
    query,
    refs: [
      { type: 'entity', ref: lifeRef },
      ...(eventRef === undefined
        ? []
        : [{ type: 'event' as const, ref: eventRef, lenient: true as const }]),
    ],
    address: (release, [id, requested]) => ({ pathname: href(release, id, requested), query }),
  });
  if (link.kind === 'archived') {
    return link;
  }
  const {
    release,
    ids: [lifeId, requested],
    notice,
  } = link;
  const { order, as } = querySchema.parse(query);

  const contents = await contentsOf(release, lifeId, order, requested);
  if (contents === null) {
    notFound();
  }
  const place = openingPlace(readingOrder(contents), requested);
  if (place === null) {
    return { kind: 'empty', title: contents.life.name };
  }
  if (place.current.id !== requested) {
    redirect(addressOf({ pathname: href(release, lifeId, place.current.id), query }));
  }
  // "x of N" counts the life's events in time order, whatever order they were read in.
  const timePlace =
    contents.order === 'time'
      ? place
      : readingPlace(
          readingOrder((await getLifeContents(release, lifeId, 'time')) ?? contents),
          place.current.id,
        );
  return {
    kind: 'open',
    release,
    lifeId,
    notice,
    contents,
    place,
    order,
    as,
    // The life leads unless the address says someone else, or no one, does.
    perspective:
      as === undefined || (everyoneIsLife && as === EVERYONE)
        ? lifeId
        : as === EVERYONE
          ? null
          : as,
    progress: (timePlace ?? place).position,
  };
}
