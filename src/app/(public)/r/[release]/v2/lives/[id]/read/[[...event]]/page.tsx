import { Suspense } from 'react';

import { ArchivedLink } from '@/client/components/archived-link';
import { InThisLife } from '@/client/components/in-this-life';
import type { InThisLifeProps } from '@/client/components/in-this-life';
import { LinkNotices } from '@/client/components/link-notices';
import { LoadingArea } from '@/client/components/loading';
import { PageKeys } from '@/client/components/page-keys';
import { ReaderV2Bar } from '@/client/components/reader-v2-bar';
import {
  ReaderV2Crumbs,
  ReaderV2DatesLink,
  ReaderV2Layout,
} from '@/client/components/reader-v2-layout';
import { ReadingProgress } from '@/client/components/reading-progress';
import { StatusPage } from '@/client/components/status-page';
import { getReleaseLives } from '@/server/public/current-lives';
import { listedLives } from '@/server/public/lives';
import { getEventReading } from '@/server/public/read-life';
import { hrefs, weaveHref } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../../../../link-address';
import { openReading, readingMetadata } from '../../../../../open-reading';

import { EventArticle, EventPeople, EventSources } from './event-parts';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

/** Reader v2 repeats v1's pages while the two are compared, so crawlers are kept off it (M77). */
export async function generateMetadata(props: Parameters<typeof readingMetadata>[0]) {
  return { ...(await readingMetadata(props)), robots: { index: false, follow: true } };
}

/**
 * A life read event by event in reader v2 (M77), at the address of the current reader's page
 * under `/v2`, with the same params, query and link handling.
 *
 * The page has no `loading.tsx`: one at or above it would show its fallback in place of the whole
 * page on every page turn. The page waits only for what is kept per release (the life's contents
 * and the list of lives) and draws the breadcrumb and the frame of both columns from them. The
 * event's own reading streams in behind `Suspense`, so a turn of the page leaves the header,
 * breadcrumb and side column in place and only the article shows a spinner.
 */
export default async function ReadLifeV2Page({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; id: string; event?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const opened = await openReading({
    params,
    searchParams,
    href: hrefs.lifeReading,
    everyoneIsLife: true,
  });
  if (opened.kind === 'archived') {
    return <ArchivedLink title={opened.title} />;
  }
  if (opened.kind === 'empty') {
    return <StatusPage title={opened.title} text={strings.reading.empty} />;
  }
  const { release, lifeId, notice, contents, place, order, as, perspective, progress } = opened;
  const { current } = place;
  const lives = listedLives(await getReleaseLives(release));
  // Who the event is read as, for what a shared link says.
  const readAsLife = lives.find((life) => life.id === perspective);
  const readAs =
    readAsLife === undefined
      ? null
      : [readAsLife.name, readAsLife.honorific?.ligature].filter(Boolean).join(' ');
  // Read once; the article and the sources both wait for it.
  const reading = getEventReading(release, current.id, perspective, lifeId);

  const hrefOf = (eventId: string) => hrefs.lifeReading(release, lifeId, eventId, contents.order);
  const neighbour = (step: (typeof place)['current'] | null) =>
    step === null ? null : { title: step.title, href: hrefOf(step.id) };
  const rowOf = (row: (typeof contents.items)[number]) => ({ ...row, href: hrefOf(row.id) });
  const turns = { previous: neighbour(place.previous), next: neighbour(place.next) };
  // A fresh boundary for each event (and whose part leads), so a turn shows the spinner again.
  const eventPlace = { release, lifeId, order: contents.order, v2: true };
  const turn = `${current.id}-${perspective ?? 'everyone'}`;
  // The card of the side column, and of the phone reading bar's sheet.
  const inThisLife: InThisLifeProps = {
    lifeName: contents.life.name,
    weaveHref: weaveHref(release, { entities: [lifeId], mode: 'lanes', eventId: current.id }),
    order: contents.order,
    kind: contents.kind,
    headings: contents.headings,
    items: contents.items.map(rowOf),
    unplaced: contents.unplaced.map(rowOf),
    currentId: current.id,
    position: progress,
    total: place.total,
    previousHref: turns.previous?.href ?? null,
    nextHref: turns.next?.href ?? null,
  };

  return (
    <>
      <LinkNotices notice={notice} />
      <ReaderV2Layout
        breadcrumb={
          <ReaderV2Crumbs
            release={release}
            life={{
              id: lifeId,
              name: contents.life.name,
              arabic: contents.life.arabic,
              honorific: contents.life.honorific,
            }}
            lives={lives}
            eventTitle={current.title}
            readAs={readAs}
            currentReaderHref={hrefs.lifeReadingV1(release, lifeId, current.id, order, as)}
          />
        }
        main={
          <Suspense key={turn} fallback={<LoadingArea fill />}>
            <EventArticle reading={reading} place={eventPlace} turns={turns} />
          </Suspense>
        }
        side={
          <>
            {/* From the contents alone, so it stays while the event loads; a new key opens the new event's period. */}
            <InThisLife key={current.id} {...inThisLife} />
            <Suspense key={turn} fallback={null}>
              <EventPeople reading={reading} place={eventPlace} />
              <EventSources reading={reading} />
            </Suspense>
            <ReaderV2DatesLink />
          </>
        }
      />
      <ReadingProgress
        release={release}
        scope="life"
        id={lifeId}
        target={current.id}
        position={progress}
        title={current.title}
      />
      <ReaderV2Bar life={inThisLife} turns={turns} />
      <PageKeys previousHref={turns.previous?.href ?? null} nextHref={turns.next?.href ?? null} />
    </>
  );
}
