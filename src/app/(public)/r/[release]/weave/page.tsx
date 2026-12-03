import { notFound } from 'next/navigation';

import { DisplaySettingsButton } from '@/client/components/display-settings-button';
import { layoutWeave } from '@/client/components/weave/layout';
import { WeaveCanvas } from '@/client/components/weave/weave-canvas';
import { toAppError } from '@/server/http';
import { getPinnedWeave } from '@/server/public/pinned-weave';
import type { Weave } from '@/server/public/weave';
import { plural } from '@/shared/helpers';
import { comparisonQuerySchema, releaseParamSchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import styles from './page.module.css';

// A release is pinned by its number, but the pages read it from the database at request time.
export const dynamic = 'force-dynamic';

type Query = Record<string, string | string[] | undefined>;

/** The weave of a release, or the page's 404: a bad query, an unknown release, an unpublished life. */
async function readWeave(releaseParam: string, query: Query): Promise<Weave> {
  const release = releaseParamSchema.safeParse(releaseParam);
  // A repeated parameter is not a valid value of any of them, so it is a bad query.
  const request = comparisonQuerySchema.safeParse({ ...query, cursor: undefined });
  if (!release.success || !request.success) {
    notFound();
  }
  const { entities, from, to, mode } = request.data;
  try {
    return await getPinnedWeave(release.data, { entities, from, to, mode });
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      notFound();
    }
    throw error;
  }
}

/**
 * The weave (W3 on the web, M5 on a phone): the lives of `?entities=` as threads down one
 * calendar, in the release named by the path. `?from=` and `?to=` keep only the events in that
 * window, as the comparison read does; the canvas draws every event it is given.
 */
export default async function WeavePage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const weave = await readWeave((await params).release, await searchParams);
  const ongoing = new Set(weave.lives.filter((life) => life.isOngoing).map((life) => life.id));
  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <h1>{plural(weave.lives.length, strings.weave.title)}</h1>
        <DisplaySettingsButton>{strings.footer.displaySettings}</DisplaySettingsButton>
      </div>
      <WeaveCanvas
        release={weave.release}
        layout={layoutWeave(weave.comparison, ongoing)}
        lives={weave.lives}
      />
    </div>
  );
}
