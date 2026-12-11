'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';

import { useReplaceAddress } from '@/client/helpers/use-replace-address';
import type { DateWords } from '@/shared/calendar';
import { WEAVE_BANDS, hrefs, weaveV1Href } from '@/shared/model';
import type {
  ComparisonResponse,
  EntityType,
  NumrangeBounds,
  WeaveBand,
  WeavePassages,
  WeavesV2State,
} from '@/shared/model';

import type { LifeListItem } from '../life-list';
import type { UndatedEvents } from '../weave/list-rows';
import { WeaveListBody } from '../weave/weave-list';
import type { WeaveLifeView } from '../weave/weave-names';
import { WeaveV2Toolbar } from '../weave-v2-toolbar';

import { displayChoices, neighbourLink } from './period-links';
import { StorylineCanvas } from './storyline-canvas';
import styles from './weave-v2-view.module.css';

/** A life of the weave as the page sends it: its names, what picks its avatar, and whether its thread ends. */
export type WeaveV2Life = Pick<WeaveLifeView, 'id' | 'name' | 'arabic' | 'honorific'> & {
  readonly entityType: EntityType;
  readonly honorificKey: string | null;
  readonly avatarKey: string | null;
  readonly isOngoing: boolean;
};

/** The period the page opened (M87): its own words, and the periods either side of it in start order. */
export interface WeaveV2Period {
  readonly id: string;
  readonly name: string;
  readonly years: DateWords | null;
  readonly previous: { readonly id: string; readonly name: string } | null;
  readonly next: { readonly id: string; readonly name: string } | null;
  /** How many events "Everyone's events" lists for it: those dated inside, and those that might fall inside (M94). */
  readonly everyone: number;
}

/** The range of years the page opened (M93): its title in both calendars, and the window it covers. */
export interface WeaveV2Range {
  readonly title: DateWords;
  readonly extent: NumrangeBounds;
  /** How many events "Everyone's events" lists for the years (M94). */
  readonly everyone: number;
}

export interface WeaveV2ViewProps {
  /** The release the weave was read in. */
  readonly release: number;
  /** The release the address pins, or `null` when it follows the current one. */
  readonly pinned: number | null;
  /** "4 lives": the page's heading, in the toolbar. */
  readonly title: string;
  /**
   * The address as it was opened: the lives it names (none for a period alone), the period, the
   * event the weave was at, the view and the display choices. Whether only shared moments are
   * drawn, the bands, and the open event are the view's to change from here.
   */
  readonly state: WeavesV2State;
  /** The lives of the weave in lane order. */
  readonly lives: readonly WeaveV2Life[];
  /** Every life of the release, for "+ Add a life". */
  readonly allLives: readonly LifeListItem[];
  /** The period the weave is of, with the periods before and after it; `null` for the whole lives. */
  readonly period: WeaveV2Period | null;
  /** The years the weave is of, in place of a period; none when it is of a period or the whole lives. */
  readonly range?: WeaveV2Range;
  /** The busiest people of the period or the years, which the current weave opens with when no life is named. */
  readonly busiest: readonly string[];
  readonly comparison: ComparisonResponse;
  readonly undated: UndatedEvents;
  readonly passages: WeavePassages;
  /** The Share button of the toolbar. */
  readonly share: ReactNode;
}

/**
 * Weave v2's canvas state (M86, design 1b): the toolbar over the storyline, or over the list when
 * the address says `view=list`. It holds what the reader changes without leaving the page: Shared
 * moments only, the bands, and the open row, and keeps the address in step with them
 * (`replaceState`), so a link to it opens the same view. The open event shows in a pane beside the
 * canvas, or in a tray on a phone (M88); back and forward do not step through opened events,
 * as on the current weave.
 */
export function WeaveV2View({
  release,
  pinned,
  title,
  state,
  lives,
  allLives,
  period,
  range,
  busiest,
  comparison,
  undated,
  passages,
  share,
}: WeaveV2ViewProps) {
  const [sharedOnly, setSharedOnly] = useState(state.sharedOnly === true);
  const [bands, setBands] = useState<readonly WeaveBand[]>(state.bands ?? []);
  const [open, setOpen] = useState<string | null>(state.open ?? null);

  // What the address says now: the lives it named, and what the reader changed since it opened.
  const { sharedOnly: _shared, bands: _bands, open: _open, as: _as, ...fixed } = state;
  const now: WeavesV2State = {
    ...fixed,
    ...(sharedOnly ? { sharedOnly } : {}),
    ...(bands.length === 0 ? {} : { bands }),
    // Who it is read as goes with the open event, and is gone when it is closed.
    ...(open === null ? {} : { open, ...(state.as === undefined ? {} : { as: state.as }) }),
  };
  const ids = lives.map((life) => life.id);
  const address = hrefs.weavesV2(pinned, now);

  // The address follows the view, never before the first change.
  useReplaceAddress(address);

  // The links keep the lives that are drawn, however the address named them.
  const withLives: WeavesV2State = { ...now, entities: ids };
  const { view: _view, ...withoutView } = withLives;
  const toolbarLives = lives.map(({ entityType, honorificKey, avatarKey, ...life }) => ({
    ...life,
    avatar: { entityType, honorificKey, avatarKey },
    readHref: hrefs.lifeReading(release, life.id),
    removeHref:
      lives.length < 2
        ? null
        : hrefs.weavesV2(pinned, {
            ...withLives,
            entities: ids.filter((id) => id !== life.id),
          }),
  }));
  // A period's neighbours keep the lives as the address named them (`neighbourLink`); Show all
  // keeps the lives that are drawn; "Everyone's events" keeps the window and the lives as named.
  const display = displayChoices(state);
  const { view: _list, open: _opened, as: _readAs, eventId: _at, ...weaveNow } = now;
  const everyoneAt = (count: number) => ({
    href: hrefs.weavesV2(pinned, { ...weaveNow, everyone: true }),
    count,
  });
  const current = state.view === 'list' ? 'list' : 'weave';

  const toggleBand = (band: WeaveBand) => {
    setBands(WEAVE_BANDS.filter((each) => (each === band) !== bands.includes(each)));
  };

  return (
    <>
      <WeaveV2Toolbar
        title={title}
        release={pinned}
        state={withLives}
        lives={toolbarLives}
        allLives={allLives}
        current={current}
        weaveHref={hrefs.weavesV2(pinned, withoutView)}
        listHref={hrefs.weavesV2(pinned, { ...withoutView, view: 'list' })}
        share={share}
        sharedOnly={sharedOnly}
        bands={bands}
        onSharedOnly={() => {
          setSharedOnly(!sharedOnly);
        }}
        onBand={toggleBand}
        backHref={weaveV1Href(release, now, busiest)}
      />
      {current === 'list' ? (
        <WeaveListBody
          release={release}
          comparison={comparison}
          lives={lives}
          undated={undated}
          sharedOnly={sharedOnly}
          currentEventId={state.eventId ?? null}
          sharedToggleHref={null}
          everyEvent
        />
      ) : (
        <div className={styles.split}>
          <StorylineCanvas
            release={release}
            comparison={comparison}
            lives={lives}
            passages={passages}
            sharedOnly={sharedOnly}
            bands={bands}
            open={open}
            readAs={state.as ?? null}
            target={state.open ?? state.eventId ?? null}
            {...(period === null
              ? {}
              : {
                  period: {
                    eventId: period.id,
                    name: period.name,
                    years: period.years,
                    showAllHref: hrefs.weavesV2(pinned, { ...display, entities: ids }),
                    previous: neighbourLink(pinned, state, period.previous),
                    next: neighbourLink(pinned, state, period.next),
                    everyone: everyoneAt(period.everyone),
                  },
                })}
            {...(range === undefined
              ? {}
              : {
                  range: {
                    title: range.title,
                    extent: range.extent,
                    everyone: everyoneAt(range.everyone),
                    showAllHref: hrefs.weavesV2(pinned, { ...display, entities: ids }),
                  },
                })}
            periodHref={(periodId) =>
              hrefs.weavesV2(pinned, { ...display, entities: ids, period: periodId })
            }
            onOpen={setOpen}
          />
        </div>
      )}
    </>
  );
}
