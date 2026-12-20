import { notFound } from 'next/navigation';

import { AlsoAliveSection } from '@/client/components/also-alive-section';
import { ArchivedLink } from '@/client/components/archived-link';
import { WhereItSits } from '@/client/components/life-timeline';
import { LinkNotices } from '@/client/components/link-notices';
import { PageKeys } from '@/client/components/page-keys';
import { ReaderSwitchLink } from '@/client/components/reader-switch-link';
import { ReadingArticle } from '@/client/components/reading-article';
import { ReadingChrome } from '@/client/components/reading-chrome';
import { ReadingLayout } from '@/client/components/reading-layout';
import { ReadingProgress } from '@/client/components/reading-progress';
import { StatusPage } from '@/client/components/status-page';
import { getReleaseLives } from '@/server/public/current-lives';
import { listedLives } from '@/server/public/lives';
import { getEventAlsoAlive, getEventReading } from '@/server/public/read-life';
import { fillTemplate } from '@/shared/helpers';
import { headingOf, hrefs, lifeTimeline, readingOrder } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../../../link-address';
import { openReading, readingMetadata } from '../../../../open-reading';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

export const generateMetadata = readingMetadata;

/**
 * A life read event by event (W2, M2, M3). An event the life does not have in this release (a
 * saved place from an older release, say) opens the life at its start; so does `/read`.
 */
export default async function ReadLifePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; id: string; event?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const opened = await openReading({ params, searchParams, href: hrefs.lifeReadingV1 });
  if (opened.kind === 'archived') {
    return <ArchivedLink title={opened.title} />;
  }
  if (opened.kind === 'empty') {
    return <StatusPage title={opened.title} text={strings.reading.empty} />;
  }
  const { release, lifeId: id, notice, contents, place, order, as, perspective, progress } = opened;
  const steps = readingOrder(contents);
  const { current } = place;

  const [reading, alsoAlive, lives] = await Promise.all([
    getEventReading(release, current.id, perspective, id),
    getEventAlsoAlive(release, current.id, id),
    getReleaseLives(release),
  ]);
  if (reading === null) {
    notFound();
  }
  const hrefOf = (eventId: string, chosen = contents.order) =>
    hrefs.lifeReadingV1(release, id, eventId, chosen);
  const rowOf = (row: (typeof steps)[number]) => ({ ...row, href: hrefOf(row.id) });
  const neighbour = (step: (typeof steps)[number] | null) =>
    step === null ? null : { title: step.title, href: hrefOf(step.id) };
  const previous = neighbour(place.previous);
  const next = neighbour(place.next);

  const headingId = headingOf(current, contents.kind);
  const headingTitle = contents.headings.find((heading) => heading.id === headingId)?.title;
  const eyebrow = fillTemplate(
    headingTitle === undefined ? strings.reading.eyebrowNoChapter : strings.reading.eyebrow,
    { chapter: headingTitle ?? '', position: place.position, total: place.total },
  );

  // Where the event sits among the life's headings (chapters, or periods), in the order the reader is in.
  const timeline = {
    segments: lifeTimeline(
      steps,
      contents.headings.map((heading) => heading.id),
      current.id,
      contents.kind,
    ),
    kind: contents.kind,
    headings: contents.headings,
    here: {
      position: place.position,
      total: place.total,
      years: current.years,
      period: contents.periods.find((period) => period.id === current.periodId)?.title ?? null,
    },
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
          // A heading opens its chapter's or period's own page, read as this person.
          kind={contents.kind}
          headings={contents.headings.map((heading) => ({
            ...heading,
            href: hrefs.event(release, heading.id, id),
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
              <ReaderSwitchLink
                href={hrefs.lifeReading(release, id, current.id, order, as)}
                label={strings.reading.v2.try}
              />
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
          position={progress}
          title={current.title}
        />
        <PageKeys previousHref={previous?.href ?? null} nextHref={next?.href ?? null} />
      </ReadingLayout>
    </>
  );
}
