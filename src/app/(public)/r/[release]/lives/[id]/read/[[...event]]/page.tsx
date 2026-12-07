import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { AlsoAliveSection } from '@/client/components/also-alive-section';
import { ArchivedLink } from '@/client/components/archived-link';
import { WhereItSits } from '@/client/components/life-timeline';
import { LinkNotices } from '@/client/components/link-notices';
import { PageKeys } from '@/client/components/page-keys';
import { titled } from '@/client/components/page-title';
import { ReadingArticle } from '@/client/components/reading-article';
import { ReadingChrome } from '@/client/components/reading-chrome';
import { ReadingLayout } from '@/client/components/reading-layout';
import { ReadingProgress } from '@/client/components/reading-progress';
import { StatusPage } from '@/client/components/status-page';
import { getReleaseLives } from '@/server/public/current-lives';
import { listedLives } from '@/server/public/lives';
import { getEventAlsoAlive, getEventReading, getLifeContents } from '@/server/public/read-life';
import { fillTemplate } from '@/shared/helpers';
import {
  EVERYONE,
  contentsOrderSchema,
  hrefs,
  idSchema,
  lifeTimeline,
  openingPlace,
  readAsSchema,
  readingOrder,
  readingPlace,
  releaseParamSchema,
} from '@/shared/model';
import type { ContentsOrder } from '@/shared/model';
import { strings } from '@/shared/strings';

import { addressOf } from '../../../../link-address';
import type { Query } from '../../../../link-address';
import { openLink } from '../../../../open-link';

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
  /** Without it, the author's telling when the life has one, else time order. */
  order: contentsOrderSchema.optional().catch(undefined),
  /** Whose part leads: an entity, or everyone. Without it, the life being read. */
  as: readAsSchema.optional().catch(undefined),
});

type Search = Promise<Query>;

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
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Search;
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

  const contents = await contentsOf(release, id, order, requested);
  if (contents === null) {
    notFound();
  }
  const steps = readingOrder(contents);
  const place = openingPlace(steps, requested);
  if (place === null) {
    return <StatusPage title={contents.life.name} text={strings.reading.empty} />;
  }
  const { current } = place;
  if (current.id !== requested) {
    redirect(addressOf({ pathname: hrefs.lifeReading(release, id, current.id), query }));
  }

  // The life leads unless the address says someone else, or no one, does.
  const [reading, alsoAlive, lives] = await Promise.all([
    getEventReading(release, current.id, as === undefined ? id : as === EVERYONE ? null : as, id),
    getEventAlsoAlive(release, current.id, id),
    getReleaseLives(release),
  ]);
  if (reading === null) {
    notFound();
  }
  const hrefOf = (eventId: string, chosen = contents.order) =>
    hrefs.lifeReading(release, id, eventId, chosen);
  const rowOf = (row: (typeof steps)[number]) => ({ ...row, href: hrefOf(row.id) });
  // "x of N" counts the life's events in time order, whatever order they were read in.
  const progressPlace =
    contents.order === 'time'
      ? place
      : readingPlace(
          readingOrder((await getLifeContents(release, id, 'time')) ?? contents),
          current.id,
        );
  const neighbour = (step: (typeof steps)[number] | null) =>
    step === null ? null : { title: step.title, href: hrefOf(step.id) };
  const previous = neighbour(place.previous);
  const next = neighbour(place.next);

  const chapterTitle = contents.chapters.find((chapter) => chapter.id === current.chapterId)?.title;
  const eyebrow = fillTemplate(
    chapterTitle === undefined ? strings.reading.eyebrowNoChapter : strings.reading.eyebrow,
    { chapter: chapterTitle ?? '', position: place.position, total: place.total },
  );

  // Where the event sits among the life's chapters, in the order the reader is in.
  const timeline = {
    segments: lifeTimeline(
      steps,
      contents.chapters.map((chapter) => chapter.id),
      current.id,
    ),
    chapters: contents.chapters,
    here: { position: place.position, total: place.total, years: current.years },
  };

  return (
    <>
      <LinkNotices notice={notice} />
      <ReadingLayout>
        <ReadingChrome
          name={contents.life.name}
          arabic={contents.life.arabic}
          honorific={contents.life.honorific}
          contentsLabel={strings.reading.contents.label}
          life={{
            release,
            id,
            lives: listedLives(lives),
            compareHref: hrefs.compare(release, { entities: [id], eventId: current.id }),
            timeline,
          }}
          {...(contents.hasTelling
            ? {
                order: {
                  current: contents.order,
                  hrefs: {
                    time: hrefOf(current.id, 'time'),
                    telling: hrefOf(current.id, 'telling'),
                  },
                },
              }
            : {})}
          // A chapter heading opens the chapter's own page, read as this person.
          chapters={contents.chapters.map((chapter) => ({
            ...chapter,
            href: hrefs.event(release, chapter.id, id),
          }))}
          items={contents.items.map(rowOf)}
          unplaced={contents.unplaced.map(rowOf)}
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
          asideLead={
            <>
              <WhereItSits {...timeline} />
              <AlsoAliveSection
                release={release}
                life={{ id, name: contents.life.name }}
                eventId={current.id}
                lives={alsoAlive}
              />
            </>
          }
        />
        <ReadingProgress
          release={release}
          scope="life"
          id={id}
          target={current.id}
          position={(progressPlace ?? place).position}
          title={current.title}
        />
        <PageKeys previousHref={previous?.href ?? null} nextHref={next?.href ?? null} />
      </ReadingLayout>
    </>
  );
}
