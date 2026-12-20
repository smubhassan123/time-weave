import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { PageKeys } from '@/client/components/page-keys';
import { titled } from '@/client/components/page-title';
import { ReadingArticle } from '@/client/components/reading-article';
import { ReadingChrome } from '@/client/components/reading-chrome';
import { NothingToRead, ReadingLayout } from '@/client/components/reading-layout';
import { ReadingProgress } from '@/client/components/reading-progress';
import { getEventReading, getPathContents } from '@/server/public/read-life';
import { fillTemplate } from '@/shared/helpers';
import { distinctSources, hrefs, idSchema, openingPlace, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import { addressOf } from '../../../link-address';
import type { Query } from '../../../link-address';
import { openLink } from '../../../open-link';

// A release is read from the database, which the build has none of; every answer is kept per
// release by the loaders, so this only decides what to do with it.
export const dynamic = 'force-dynamic';

/**
 * `/paths/{id}` opens a reading path at its first step; `/paths/{id}/read/{itemId}` at one of
 * them, which the address names by its item id so that reordering never breaks it.
 */
const stepSchema = z.tuple([z.literal('read'), idSchema.optional()]).or(z.tuple([]));

/** Used for the page title only: the page itself takes ids and slugs through `openLink`. */
const paramsSchema = z.object({
  release: releaseParamSchema,
  id: idSchema,
  step: stepSchema.optional(),
});

/**
 * A page title is the step and the path it is read in; the step is the one the page opens at,
 * which is the first of the path's when the address names none the path has.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const parsed = paramsSchema.safeParse(await params);
  const contents = parsed.success
    ? await getPathContents(parsed.data.release, parsed.data.id)
    : null;
  if (!parsed.success || contents === null) {
    return {};
  }
  const place = openingPlace(contents.steps, parsed.data.step?.[1]);
  return titled(place?.current.title ?? contents.title, contents.title);
}

/**
 * A reading path read step by step (W2 and W1's "The author’s tellings", M45): the same page as
 * a life, in the author's order, each step read through its own perspective. A step the path
 * does not have in this release (a saved place from an older release, say) opens the path at
 * its start; so does `/paths/{id}`.
 */
export default async function ReadPathPage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string; id: string; step?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const { release: releaseParam, id: pathRef, step } = await params;
  const query = await searchParams;
  const parsed = stepSchema.safeParse(step ?? []);
  if (!parsed.success) {
    notFound();
  }
  const [, requested] = parsed.data;
  const link = await openLink({
    release: releaseParam,
    query,
    refs: [{ type: 'reading_path', ref: pathRef }],
    address: (release, [id]) => ({ pathname: hrefs.path(release, id, requested), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const {
    release,
    ids: [id],
    notice,
  } = link;

  const contents = await getPathContents(release, id);
  if (contents === null) {
    notFound();
  }
  const place = openingPlace(contents.steps, requested);
  if (place === null) {
    return (
      <NothingToRead>
        {contents.title}: {strings.reading.path.empty}
      </NothingToRead>
    );
  }
  const { current } = place;
  if (current.id !== requested || step?.[0] !== 'read') {
    redirect(addressOf({ pathname: hrefs.path(release, id, current.id), query }));
  }

  const reading = await getEventReading(
    release,
    current.eventId,
    current.perspective,
    null,
    current.endpoint,
  );
  if (reading === null) {
    notFound();
  }
  const rowOf = (row: (typeof contents.steps)[number]) => ({
    ...row,
    href: hrefs.path(release, id, row.id),
  });
  const neighbour = (row: (typeof contents.steps)[number] | null) =>
    row === null ? null : { title: row.title, href: hrefs.path(release, id, row.id) };
  const previous = neighbour(place.previous);
  const next = neighbour(place.next);

  return (
    <>
      <LinkNotices notice={notice} />
      <ReadingLayout>
        <ReadingChrome
          name={contents.title}
          arabic={undefined}
          honorific={undefined}
          contentsLabel={strings.reading.path.contents}
          summary={contents.summary}
          kind="chapter"
          headings={[]}
          items={contents.steps.map(rowOf)}
          unplaced={[]}
          currentId={current.id}
          position={place.position}
          previousHref={previous?.href ?? null}
          nextHref={next?.href ?? null}
        />
        <ReadingArticle
          // A step at one end of a life reads that end, so it is titled by it.
          reading={{
            ...reading,
            event: {
              ...reading.event,
              // The sources the step's note cites are listed with the event's.
              sources: distinctSources([...reading.event.sources, ...current.noteSources]),
              ...(current.endpoint === null ? {} : { title: current.title, titleAr: null }),
            },
          }}
          place={{ release, lifeId: null }}
          eyebrow={fillTemplate(strings.reading.path.eyebrow, {
            path: contents.title,
            position: place.position,
            total: place.total,
          })}
          turns={{ previous, next }}
          note={current.noteHtml}
        />
        <ReadingProgress
          release={release}
          scope="path"
          id={id}
          target={current.id}
          position={place.position}
          title={current.title}
        />
        <PageKeys previousHref={previous?.href ?? null} nextHref={next?.href ?? null} />
      </ReadingLayout>
    </>
  );
}
