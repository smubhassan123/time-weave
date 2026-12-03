import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { PageKeys } from '@/client/components/page-keys';
import { titled } from '@/client/components/page-title';
import { ReadingArticle } from '@/client/components/reading-article';
import { ReadingChrome } from '@/client/components/reading-chrome';
import { ReadingProgress } from '@/client/components/reading-progress';
import { getEventReading, getLifeContents } from '@/server/public/read-life';
import { fillTemplate } from '@/shared/helpers';
import {
  EVERYONE,
  contentsOrderSchema,
  hrefs,
  idSchema,
  openingPlace,
  readAsSchema,
  readingOrder,
  releaseParamSchema,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import { addressOf } from '../../../../link-address';
import type { Query } from '../../../../link-address';
import { openLink } from '../../../../open-link';

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

/** Used for the page title only: the page itself takes ids and slugs through `openLink`. */
const paramsSchema = z.object({
  release: releaseParamSchema,
  id: idSchema,
  /** `/read` opens the life at its start; `/read/{eventId}` at one of its events. */
  event: z.array(idSchema).max(1).optional(),
});
const querySchema = z.object({
  order: contentsOrderSchema.catch('time'),
  /** Whose part leads: an entity, or everyone. Without it, the life being read. */
  as: readAsSchema.optional().catch(undefined),
});

type Search = Promise<Query>;

/**
 * A page title is the event and the life it is read in; the event is the one the page opens at,
 * which is the first of the life's when the address names none the life has.
 */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Search;
}): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const contents = parsed.success
    ? await getLifeContents(
        parsed.data.release,
        parsed.data.id,
        querySchema.parse(await searchParams).order,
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

/**
 * A life read event by event (W2, M2, M3). An event the life does not have in this release (a
 * saved place from an older release, say) opens the life at its start; so does `/read`.
 */
export default async function ReadLifePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; id: string; event?: string[] }>;
  searchParams: Search;
}) {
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
    address: (release, [id, requested]) => ({
      pathname: hrefs.lifeReading(release, id, requested),
      query,
    }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id, requested],
    notice,
  } = link;
  const { order, as } = querySchema.parse(query);

  const contents = await getLifeContents(release, id, order);
  if (contents === null) {
    notFound();
  }
  const steps = readingOrder(contents);
  const place = openingPlace(steps, requested);
  if (place === null) {
    return (
      <p className={styles.empty}>
        {contents.life.name}: {strings.reading.empty}
      </p>
    );
  }
  const { current } = place;
  if (current.id !== requested) {
    redirect(addressOf({ pathname: hrefs.lifeReading(release, id, current.id), query }));
  }

  // The life leads unless the address says someone else, or no one, does.
  const reading = await getEventReading(
    release,
    current.id,
    as === undefined ? id : as === EVERYONE ? null : as,
    id,
  );
  if (reading === null) {
    notFound();
  }
  const hrefOf = (eventId: string) => hrefs.lifeReading(release, id, eventId, contents.order);
  const neighbour = (step: (typeof steps)[number] | null) =>
    step === null ? null : { title: step.title, href: hrefOf(step.id) };
  const previous = neighbour(place.previous);
  const next = neighbour(place.next);

  const chapterTitle = contents.chapters.find((chapter) => chapter.id === current.chapterId)?.title;
  const eyebrow = fillTemplate(
    chapterTitle === undefined ? strings.reading.eyebrowNoChapter : strings.reading.eyebrow,
    { chapter: chapterTitle ?? '', position: place.position, total: place.total },
  );

  return (
    <>
      <LinkNotices notice={notice} />
      <div className={styles.reading}>
        <ReadingChrome
          release={release}
          lifeId={id}
          name={contents.life.name}
          arabic={contents.life.arabic}
          honorific={contents.life.honorific}
          order={contents.order}
          hasTelling={contents.hasTelling}
          chapters={contents.chapters}
          items={contents.items}
          unplaced={contents.unplaced}
          currentId={current.id}
          position={place.position}
          previousHref={previous?.href ?? null}
          nextHref={next?.href ?? null}
        />
        <ReadingArticle
          reading={reading}
          place={{ release, lifeId: id, order: contents.order }}
          eyebrow={eyebrow}
          turns={{ previous, next }}
        />
        <ReadingProgress
          release={release}
          lifeId={id}
          eventId={current.id}
          position={place.position}
          title={current.title}
        />
        <PageKeys previousHref={previous?.href ?? null} nextHref={next?.href ?? null} />
      </div>
    </>
  );
}
