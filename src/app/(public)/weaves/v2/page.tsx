import { notFound } from 'next/navigation';
import type { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { PageColumns } from '@/client/components/page-columns';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { WeaveListBody } from '@/client/components/weave/weave-list';
import { WeaveV2Share } from '@/client/components/weave-v2-share';
import { WeaveV2Toolbar } from '@/client/components/weave-v2-toolbar';
import { WeavesV2Picker } from '@/client/components/weaves-v2-picker';
import { WeavesV2Periods, WeavesV2Suggested } from '@/client/components/weaves-v2-side';
import { toAppError } from '@/server/http';
import { getReleaseLives } from '@/server/public/current-lives';
import { getReleaseSuggestedPeopleWeaves } from '@/server/public/current-suggested-weaves';
import { getReleaseWeavePeriods } from '@/server/public/current-weave-periods';
import { listedLives } from '@/server/public/lives';
import { orNull } from '@/server/public/or-null';
import { getPinnedWeave } from '@/server/public/pinned-weave';
import { getCurrentReleaseNumber } from '@/server/public/release';
import type { WeavePeriods } from '@/server/public/weave-periods';
import { plural } from '@/shared/helpers';
import { hrefs, weavesV2QuerySchema } from '@/shared/model';
import type { WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../../r/[release]/link-address';
import { openLink } from '../../r/[release]/open-link';

import styles from './page.module.css';

// The live release changes when the author publishes, and nothing here may need a database
// when the app is built.
export const dynamic = 'force-dynamic';

/** Weave v2 repeats the Weaves page and the weave while the two are compared, so crawlers are kept off it (M85). */
export const metadata = {
  ...titled(strings.weavesV2.title),
  robots: { index: false, follow: true },
};

type Request = z.output<typeof weavesV2QuerySchema>;

/**
 * What an address of weave v2 keeps while the reader adds or removes a life, or turns the list's
 * filter: the period, the event the weave was at and the one open, the filter, the bands, and
 * the display choices it was shared with. The lives are the page's own.
 */
function keptOf(request: Request, period: string | null): WeavesV2State {
  const { dates, ages } = request;
  return {
    ...(period === null ? {} : { period }),
    ...(request.cursor?.kind === 'event' ? { eventId: request.cursor.eventId } : {}),
    ...(request.open === undefined ? {} : { open: request.open }),
    ...(request.as === undefined ? {} : { as: request.as }),
    ...(request.shared === '1' ? { sharedOnly: true } : {}),
    ...(request.bands === undefined ? {} : { bands: request.bands }),
    ...(request.view === undefined ? {} : { view: request.view }),
    dates,
    ages,
  };
}

/** The landing (1c): search and picks beside the periods and suggested weaves, people only. */
async function landing(release: number, pinned: number | null) {
  const [lives, periods, suggested] = await Promise.all([
    getReleaseLives(release),
    getReleaseWeavePeriods(release),
    getReleaseSuggestedPeopleWeaves(release),
  ]);
  const listed = listedLives(lives);
  const text = strings.weavesV2;
  const head = <PageHead title={text.heading} intro={text.intro} />;
  if (listed.length === 0) {
    return (
      <div className={styles.landing}>
        {head}
        <p className={styles.empty}>{strings.lives.empty}</p>
      </div>
    );
  }
  const options = periods.periods.map(({ id, name, years, events }) => ({
    id,
    name,
    years,
    events,
  }));
  const suggestions = suggested.weaves.flatMap(({ lives: [first, second], shared }) => {
    const [a, b] = [first, second].map((one) => listed.find((life) => life.id === one.id));
    return a === undefined || b === undefined ? [] : [{ lives: [a, b] as const, shared }];
  });
  return (
    <div className={styles.landing}>
      <PageColumns
        head={head}
        main={<WeavesV2Picker release={pinned} lives={listed} periods={options} />}
        side={
          <>
            {options.length === 0 ? null : <WeavesV2Periods release={pinned} periods={options} />}
            {suggestions.length === 0 ? null : (
              <WeavesV2Suggested release={pinned} weaves={suggestions} />
            )}
          </>
        }
      />
    </div>
  );
}

/** The weave, or the page's 404 when a life or period is not in the release. */
async function readWeave(
  release: number,
  lives: readonly string[],
  period: WeavePeriods['periods'][number] | null,
) {
  try {
    return await getPinnedWeave(release, {
      entities: lives,
      // The period is the window the weave is read in, as its own extent says, never narrowed.
      from: period?.extent.lower ?? undefined,
      to: period?.extent.upper ?? undefined,
      mode: 'lanes',
    });
  } catch (error) {
    if (toAppError(error).code === 'not_found') {
      notFound();
    }
    throw error;
  }
}

/**
 * The canvas state (1b): the weave's frame, which is the site header, the weave v2 toolbar and,
 * for now, the current weave's list view. The lives are `entities=`, or the busiest people of the
 * `period=` when only that is given.
 */
async function canvas(
  release: number,
  pinned: number | null,
  request: Request,
  /** The ids the link resolved: the lives named, then the period. */
  ids: readonly string[],
) {
  const named = request.entities?.length ?? 0;
  const periodId = request.period === undefined ? null : (ids[named] ?? null);
  const period =
    periodId === null
      ? null
      : ((await getReleaseWeavePeriods(release)).periods.find((one) => one.id === periodId) ??
        notFound());
  const entities = named > 0 ? ids.slice(0, named) : (period?.busiest.map(({ id }) => id) ?? []);
  const [weave, lives] = await Promise.all([
    readWeave(release, entities, period),
    getReleaseLives(release),
  ]);

  const kept = keptOf(request, period?.id ?? null);
  const here: WeavesV2State = { ...kept, entities: weave.lives.map((life) => life.id) };
  const sharedOnly = request.shared === '1';
  const toolbarLives = weave.lives.map((life) => ({
    ...life,
    readHref: hrefs.lifeReading(weave.release, life.id),
    removeHref:
      weave.lives.length < 2
        ? null
        : hrefs.weavesV2(pinned, {
            ...here,
            entities: weave.lives.flatMap(({ id }) => (id === life.id ? [] : [id])),
          }),
  }));
  const { view: _view, ...withoutView } = here;
  return (
    <div className={styles.canvas}>
      <WeaveV2Toolbar
        title={plural(weave.lives.length, strings.weavesV2.canvas.title)}
        release={pinned}
        state={here}
        lives={toolbarLives}
        allLives={listedLives(lives)}
        current={request.view === 'list' ? 'list' : 'weave'}
        weaveHref={hrefs.weavesV2(pinned, withoutView)}
        listHref={hrefs.weavesV2(pinned, { ...withoutView, view: 'list' })}
        share={<WeaveV2Share names={weave.lives.map((life) => life.name)} />}
      />
      {/* The list is the body until the storyline is drawn in this frame (M86). */}
      <WeaveListBody
        release={weave.release}
        comparison={weave.comparison}
        lives={weave.lives}
        undated={weave.undated}
        sharedOnly={sharedOnly}
        currentEventId={request.cursor?.kind === 'event' ? request.cursor.eventId : null}
        sharedToggleHref={hrefs.weavesV2(pinned, { ...here, sharedOnly: !sharedOnly })}
      />
    </div>
  );
}

/**
 * Weave v2 (M85, design 1b and 1c): one page, `/weaves/v2`, beside the Weaves page and the weave.
 * With no lives or period in the address it is the landing; with `entities=` or `period=` it is
 * the canvas state. `release=` pins a published release (an old or merged link is followed as on
 * the weave), and without it the current release is read. A query that does not parse opens the
 * landing, and `zoom`, `mode`, `from` and `to` of the current weave's addresses are ignored.
 */
export default async function WeavesV2Page({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const asked = weavesV2QuerySchema.safeParse(query);
  const request: Request = asked.success ? asked.data : {};
  const pinned = request.release ?? null;
  const number = pinned ?? (await orNull(getCurrentReleaseNumber))?.release ?? null;
  if (number === null) {
    return <p className={styles.empty}>{strings.lives.empty}</p>;
  }

  const refs = [
    ...(request.entities ?? []).map((ref) => ({ type: 'entity' as const, ref })),
    ...(request.period === undefined ? [] : [{ type: 'event' as const, ref: request.period }]),
  ];
  const link = await openLink({
    release: String(number),
    query,
    refs,
    // A redirect keeps the address as it is, with the ids the link resolved, and pins the release only when it was.
    address: (to, resolved) => ({
      pathname: hrefs.weavesV2Path,
      query: {
        ...query,
        ...(request.entities === undefined
          ? {}
          : { entities: resolved.slice(0, request.entities.length).join(',') }),
        ...(request.period === undefined
          ? {}
          : { period: resolved[request.entities?.length ?? 0] }),
        ...(pinned === null ? {} : { release: String(to) }),
      },
    }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  return (
    <>
      <LinkNotices notice={link.notice} />
      {refs.length === 0
        ? await landing(link.release, pinned)
        : await canvas(link.release, pinned, request, link.ids)}
    </>
  );
}
