import { notFound } from 'next/navigation';
import type { z } from 'zod';

import { DisplaySettingsButton } from '@/client/components/display-settings-button';
import { WeaveView } from '@/client/components/weave/weave-view';
import { toAppError } from '@/server/http';
import { getPinnedWeave } from '@/server/public/pinned-weave';
import type { Weave } from '@/server/public/weave';
import { plural } from '@/shared/helpers';
import { EVERYONE, releaseParamSchema, weaveQuerySchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// A release is pinned by its number, but the pages read it from the database at request time.
export const dynamic = 'force-dynamic';

type Query = Record<string, string | string[] | undefined>;
type WeaveQuery = z.output<typeof weaveQuerySchema>;

/**
 * The weave of a release, or the page's 404: a bad query, an unknown release, an unpublished
 * life. The weave reads the whole selection once, as lanes: lanes or merged, the zoom, and the
 * filter are drawn in the browser from it, so they never read the database again.
 */
async function readWeave(
  releaseParam: string,
  query: Query,
): Promise<{ weave: Weave; request: WeaveQuery }> {
  const release = releaseParamSchema.safeParse(releaseParam);
  // A repeated parameter is not a valid value of any of them, so it is a bad query.
  const request = weaveQuerySchema.safeParse(query);
  if (!release.success || !request.success) {
    notFound();
  }
  try {
    const weave = await getPinnedWeave(release.data, {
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

/**
 * The weave (W3 on the web, M5 on a phone): the lives of `?entities=` as threads down one
 * calendar, in the release named by the path. The rest of the query says where the view is
 * (plan 9.6): `mode`, `zoom`, `cursor=event:{id}` (the weave opens scrolled to that event),
 * `shared=1`, `from`/`to`, the window it first shows, and `open={id}` with `as={id|everyone}`,
 * the event open in the pane and who it is read as. An `open` that is not in the weave is ignored.
 */
export default async function WeavePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const { weave, request } = await readWeave((await params).release, await searchParams);
  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <h1>{plural(weave.lives.length, strings.weave.title)}</h1>
        <DisplaySettingsButton>{strings.footer.displaySettings}</DisplaySettingsButton>
      </div>
      <WeaveView
        release={weave.release}
        comparison={weave.comparison}
        lives={weave.lives}
        ongoing={weave.lives.filter((life) => life.isOngoing).map((life) => life.id)}
        initial={{
          mode: request.mode,
          zoom: request.zoom ?? null,
          sharedOnly: request.shared === '1',
          eventId: request.cursor?.kind === 'event' ? request.cursor.eventId : null,
          open: weave.comparison.events.some((event) => event.id === request.open)
            ? (request.open ?? null)
            : null,
          as: request.as ?? EVERYONE,
          from: request.from ?? null,
          to: request.to ?? null,
        }}
      />
    </div>
  );
}
