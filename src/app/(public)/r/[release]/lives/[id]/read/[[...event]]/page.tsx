import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { PageKeys } from '@/client/components/page-keys';
import { ReadingArticle } from '@/client/components/reading-article';
import { ReadingChrome } from '@/client/components/reading-chrome';
import { ReadingProgress } from '@/client/components/reading-progress';
import { getLifeContents, getLifeEvent } from '@/server/public/read-life';
import {
  contentsOrderSchema,
  hrefs,
  idSchema,
  openingPlace,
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
const querySchema = z.object({ order: contentsOrderSchema.catch('time') });

/**
 * A life read event by event (W2, M2, M3). An event the life does not have in this release (a
 * saved place from an older release, say) opens the life at its start; so does `/read`.
 */
export default async function ReadLifePage({
  params,
  searchParams,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) {
    notFound();
  }
  const { release, id, event } = parsed.data;
  const { order } = querySchema.parse(await searchParams);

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

  const reading = await getLifeEvent(release, id, current.id);
  if (reading === null) {
    notFound();
  }
  const hrefOf = (eventId: string) => hrefs.lifeReading(release, id, eventId, contents.order);
  const neighbour = (step: (typeof steps)[number] | null) =>
    step === null ? null : { title: step.title, href: hrefOf(step.id) };
  const previous = neighbour(place.previous);
  const next = neighbour(place.next);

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
        release={release}
        lifeId={id}
        event={reading.event}
        parts={reading.parts}
        dates={reading.dates}
        age={reading.age}
        datingRules={reading.datingRules}
        others={reading.others}
        chapterTitle={
          contents.chapters.find((chapter) => chapter.id === current.chapterId)?.title ?? null
        }
        position={place.position}
        total={place.total}
        previous={previous}
        next={next}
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
