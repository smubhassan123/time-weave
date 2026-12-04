import { notFound } from 'next/navigation';
import type { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { initialZoom } from '@/client/components/weave/layout';
import { WeaveList } from '@/client/components/weave/weave-list';
import { WeaveSettings } from '@/client/components/weave/weave-settings';
import { WeaveView } from '@/client/components/weave/weave-view';
import { toAppError } from '@/server/http';
import { getPinnedWeave } from '@/server/public/pinned-weave';
import type { Weave } from '@/server/public/weave';
import { plural } from '@/shared/helpers';
import { EVERYONE, hrefs, weaveQuerySchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import { entityRefs } from '../link-address';
import type { Query } from '../link-address';
import { openLink } from '../open-link';

import styles from './page.module.css';

// A release is pinned by its number, but the pages read it from the database at request time.
export const dynamic = 'force-dynamic';

type WeaveQuery = z.output<typeof weaveQuerySchema>;

/**
 * The weave of a release, or the page's 404: a bad query, an unknown release, an unpublished
 * life. The weave reads the whole selection once, as lanes: lanes or merged, the zoom, and the
 * filter are drawn in the browser from it, so they never read the database again.
 */
async function readWeave(
  release: number,
  query: Query,
): Promise<{ weave: Weave; request: WeaveQuery }> {
  // A repeated parameter is not a valid value of any of them, so it is a bad query.
  const request = weaveQuerySchema.safeParse(query);
  if (!request.success) {
    notFound();
  }
  try {
    const weave = await getPinnedWeave(release, {
      entities: request.data.entities,
      from: undefined,
      to: undefined,
      mode: 'lanes',
    });
    return { weave, request: request.data };
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      notFound();
    }
    throw error;
  }
}

/** The event the weave opens at, as a link may name it (`cursor=event:{id}`, by id or slug). */
const cursorEventOf = ({ cursor }: Query) =>
  typeof cursor === 'string' && cursor.startsWith('event:')
    ? cursor.slice('event:'.length)
    : undefined;

/**
 * The weave (W3 on the web, M5 on a phone): the lives of `?entities=` as threads down one
 * calendar, in the release named by the path. The rest of the query says where the view is
 * (plan 9.6): `mode`, `zoom`, `cursor=event:{id}` (the weave opens scrolled to that event),
 * `shared=1`, `from`/`to`, the window it first shows, and `open={id}` with `as={id|everyone}`,
 * the event open in the pane and who it is read as. An `open` that is not in the weave is ignored.
 * `view=list` shows the same lives, filter, and event as a table in time order (W10, M12).
 */
export default async function WeavePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const query = await searchParams;
  const lives = entityRefs(query);
  const cursor = cursorEventOf(query);
  const link = await openLink({
    release: (await params).release,
    query,
    refs: [
      ...lives,
      ...(cursor === undefined
        ? []
        : [{ type: 'event' as const, ref: cursor, lenient: true as const }]),
    ],
    address: (release, ids) => ({
      pathname: hrefs.weavePath(release),
      query: {
        ...query,
        ...(lives.length === 0 ? {} : { entities: ids.slice(0, lives.length).join(',') }),
        ...(cursor === undefined ? {} : { cursor: `event:${ids[lives.length] ?? cursor}` }),
      },
    }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const { weave, request } = await readWeave(link.release, query);
  const opening = {
    zoom: request.zoom ?? null,
    from: request.from ?? null,
    to: request.to ?? null,
  };
  return (
    <div className={styles.page}>
      <LinkNotices notice={link.notice} />
      <div className={styles.top}>
        <h1>{plural(weave.lives.length, strings.weave.title)}</h1>
        <WeaveSettings
          names={weave.lives.map((life) => life.name)}
          openedAt={initialZoom(opening, weave.comparison)}
          eventTitles={Object.fromEntries(
            weave.comparison.events.map((event) => [event.id, event.title]),
          )}
        >
          {strings.footer.displaySettings}
        </WeaveSettings>
      </div>
      {request.view === 'list' ? (
        <WeaveList
          release={weave.release}
          comparison={weave.comparison}
          lives={weave.lives}
          undated={weave.undated}
          mode={request.mode}
          sharedOnly={request.shared === '1'}
          currentEventId={request.cursor?.kind === 'event' ? request.cursor.eventId : null}
        />
      ) : (
        <WeaveView
          release={weave.release}
          comparison={weave.comparison}
          lives={weave.lives}
          ongoing={weave.lives.filter((life) => life.isOngoing).map((life) => life.id)}
          initial={{
            mode: request.mode,
            ...opening,
            sharedOnly: request.shared === '1',
            eventId: request.cursor?.kind === 'event' ? request.cursor.eventId : null,
            date:
              request.cursor === undefined || request.cursor.kind === 'event'
                ? null
                : request.cursor,
            open: weave.comparison.events.some((event) => event.id === request.open)
              ? (request.open ?? null)
              : null,
            as: request.as ?? EVERYONE,
          }}
        />
      )}
    </div>
  );
}
