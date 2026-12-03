import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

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

import styles from './page.module.css';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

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

type Search = Promise<Record<string, string | string[] | undefined>>;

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
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Search;
}) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }
  const { release, id, event } = parsed.data;
  const { order, as } = querySchema.parse(await searchParams);

  const contents = await getLifeContents(release, id, order);
  if (contents === null) {
    notFound();
  }
  const steps = readingOrder(contents);
  const requested = event?.[0];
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
    redirect(hrefs.lifeReading(release, id, current.id, contents.order));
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
  );
}
