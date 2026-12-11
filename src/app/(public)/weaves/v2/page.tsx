import { notFound } from 'next/navigation';
import type { z } from 'zod';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { PageColumns } from '@/client/components/page-columns';
import { PageHead } from '@/client/components/page-head';
import { titled } from '@/client/components/page-title';
import { firstEra } from '@/client/components/weave/reading-words';
import type { WeaveV2Range } from '@/client/components/weave-v2/weave-v2-view';
import { WeaveV2View } from '@/client/components/weave-v2/weave-v2-view';
import { WeaveV2Share } from '@/client/components/weave-v2-share';
import { rangeWords } from '@/client/components/weaves-v2-period';
import { WeavesV2Picker } from '@/client/components/weaves-v2-picker';
import {
  SUGGESTED_PAIRS,
  WeavesV2Suggested,
  suggestedPeriods,
} from '@/client/components/weaves-v2-side';
import { toAppError } from '@/server/http';
import { getReleaseLives } from '@/server/public/current-lives';
import { getReleaseSuggestedPeopleWeaves } from '@/server/public/current-suggested-weaves';
import { getReleaseWeavePeriods } from '@/server/public/current-weave-periods';
import { listedLives } from '@/server/public/lives';
import { orNull } from '@/server/public/or-null';
import { getPinnedWeave } from '@/server/public/pinned-weave';
import { getCurrentReleaseNumber } from '@/server/public/release';
import { busiestIn } from '@/server/public/weave-periods';
import type { WeavePeriod } from '@/server/public/weave-periods';
import { labelYearEdges, readYearRange } from '@/shared/calendar';
import { plural } from '@/shared/helpers';
import { defaultDisplaySettings, hrefs, weavesV2QuerySchema } from '@/shared/model';
import type { LinkNotice, NumrangeBounds, WeavesV2State } from '@/shared/model';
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

/** The years the address names (M93), as the page reads and shows them. */
interface Years {
  /** `since` and `until` as the address wrote them; a side it left out is not here. */
  readonly state: Pick<WeavesV2State, 'since' | 'until'>;
  /** The window of the years: from the first moment of `since` to the last moment of `until`. */
  readonly extent: NumrangeBounds;
  readonly title: WeaveV2Range['title'];
}

/**
 * The years of `?since=` and `?until=` (M93), or why they are left out: a period beside them
 * wins, and words that are not a year, or a `since` after the `until`, are never a 404. A bare
 * number is a year of the first calendar of the address's own `dates`, else of the default.
 */
function readYears(request: Request): {
  years: Years | null;
  dropped: 'periodAndYears' | 'unreadableYears' | null;
} {
  const { since, until, period, dates } = request;
  if (since === undefined && until === undefined) {
    return { years: null, dropped: null };
  }
  if (period !== undefined) {
    return { years: null, dropped: 'periodAndYears' };
  }
  const read = readYearRange(since, until, firstEra(dates ?? defaultDisplaySettings.dates));
  if (!read.ok) {
    return { years: null, dropped: 'unreadableYears' };
  }
  const { first, last } = labelYearEdges(read.extent);
  return {
    years: {
      state: {
        ...(since === undefined ? {} : { since }),
        ...(until === undefined ? {} : { until }),
      },
      extent: read.extent,
      title: rangeWords(first, last),
    },
    dropped: null,
  };
}

/**
 * What an address of weave v2 keeps while the reader adds or removes a life, or turns the list's
 * filter: the period or the years, the event the weave was at and the one open, the filter, the
 * bands, and the display choices it was shared with. The lives are the page's own.
 */
function keptOf(
  request: Request,
  period: string | null,
  years: Years['state'] = {},
): WeavesV2State {
  const { dates, ages } = request;
  return {
    ...(period === null ? {} : { period }),
    ...years,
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
  const pairs = suggested.weaves
    .flatMap(({ lives: [first, second], shared }) => {
      const [a, b] = [first, second].map((one) => listed.find((life) => life.id === one.id));
      return a === undefined || b === undefined ? [] : [{ lives: [a, b] as const, shared }];
    })
    .slice(0, SUGGESTED_PAIRS);
  const quickPeriods = suggestedPeriods(options);
  return (
    <div className={styles.landing}>
      <PageColumns
        head={head}
        main={<WeavesV2Picker release={pinned} lives={listed} periods={options} />}
        side={
          quickPeriods.length + pairs.length === 0 ? null : (
            <WeavesV2Suggested release={pinned} periods={quickPeriods} weaves={pairs} />
          )
        }
      />
    </div>
  );
}

/** The weave, or the page's 404 when a life is not in the release. */
async function readWeave(
  release: number,
  lives: readonly string[],
  window: NumrangeBounds | undefined,
) {
  try {
    return await getPinnedWeave(release, {
      entities: lives,
      // The period or the years are the window the weave is read in, as their extent says, never narrowed.
      from: window?.lower ?? undefined,
      to: window?.upper ?? undefined,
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
 * The canvas state (1b): the weave v2 toolbar and the storyline, or the list when the address
 * says `view=list` (both are `WeaveV2View`). The lives are `entities=`, or the busiest people of
 * the `period=` or the years when only that is given.
 */
async function canvas(
  release: number,
  pinned: number | null,
  request: Request,
  /** The lives the link resolved, in the order the address named them. */
  named: readonly string[],
  /** The period the address named, when the release has it, and the release's periods in start order. */
  period: WeavePeriod | null,
  periods: readonly WeavePeriod[],
  /** The years the address named (M93), when they read, and who took part most in them. */
  years: (Years & { busiest: readonly string[] }) | null,
) {
  const busiest = period?.busiest.map(({ id }) => id) ?? years?.busiest ?? [];
  const entities = named.length > 0 ? named : busiest;
  const [weave, lives] = await Promise.all([
    readWeave(release, entities, period?.extent ?? years?.extent),
    getReleaseLives(release),
  ]);

  // The lives that were named are in the address; a period or years alone are its busiest people (below).
  const kept = keptOf(request, period?.id ?? null, years?.state);
  const at = periods.findIndex((one) => one.id === period?.id);
  const beside = (one: WeavePeriod | undefined) =>
    one === undefined ? null : { id: one.id, name: one.name };
  return (
    <div className={styles.canvas}>
      <WeaveV2View
        // A soft navigation from Weave to List (or back) opens the view afresh from its address.
        key={request.view ?? 'weave'}
        release={weave.release}
        pinned={pinned}
        title={plural(weave.lives.length, strings.weavesV2.canvas.title)}
        state={{ ...kept, ...(named.length > 0 ? { entities } : {}) }}
        lives={weave.lives}
        allLives={listedLives(lives)}
        period={
          period === null
            ? null
            : {
                id: period.id,
                name: period.name,
                years: period.years,
                previous: beside(periods[at - 1]),
                next: beside(periods[at + 1]),
              }
        }
        {...(years === null ? {} : { range: { title: years.title, extent: years.extent } })}
        busiest={busiest}
        comparison={weave.comparison}
        undated={weave.undated}
        passages={weave.passages}
        share={<WeaveV2Share names={weave.lives.map((life) => life.name)} />}
      />
    </div>
  );
}

/**
 * Weave v2 (M85, design 1b and 1c): one page, `/weaves/v2`, beside the Weaves page and the weave.
 * With no lives, period or years in the address it is the landing; with `entities=`, `period=` or
 * `since=` and `until=` (M93) it is the canvas state; a `period=` the release does not have, years
 * beside a period, and years that are not years are left out, with a notice. `release=`
 * pins a published release (an old or merged link is followed as on the weave), and without it
 * the current release is read. A query that does not parse opens the landing, and `zoom`,
 * `mode`, `from` and `to` of the current weave's addresses are ignored.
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
    // An event the release does not have as a period is not an error: the page does without it.
    ...(request.period === undefined
      ? []
      : [{ type: 'event' as const, ref: request.period, lenient: true as const }]),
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
  const named = link.ids.slice(0, request.entities?.length ?? 0);
  const periodId = request.period === undefined ? null : (link.ids[named.length] ?? null);
  const { years, dropped } = readYears(request);
  // The periods are read for a period, and for the busiest people of years that name no lives.
  const read =
    periodId !== null || (years !== null && named.length === 0)
      ? await getReleaseWeavePeriods(link.release)
      : null;
  const periods = periodId === null ? [] : (read?.periods ?? []);
  const period = periods.find((one) => one.id === periodId) ?? null;
  // What the address named and the release cannot show is left out, with a notice: a period it
  // does not have, years beside a period, or years that are not years.
  const left = {
    ...(periodId === null || period !== null ? {} : { unknownPeriod: true as const }),
    ...(dropped === null ? {} : { [dropped]: true as const }),
  };
  const notice: LinkNotice | null =
    Object.keys(left).length === 0
      ? link.notice
      : { edition: false, moved: null, ...link.notice, ...left };
  return (
    <>
      <LinkNotices notice={notice} />
      {named.length === 0 && period === null && years === null
        ? await landing(link.release, pinned)
        : await canvas(
            link.release,
            pinned,
            request,
            named,
            period,
            periods,
            years === null
              ? null
              : {
                  ...years,
                  busiest:
                    read === null
                      ? []
                      : busiestIn(years.extent, read.counted).busiest.map(({ id }) => id),
                },
          )}
    </>
  );
}
