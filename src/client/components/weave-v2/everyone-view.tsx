'use client';

import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';

import { useMediaQuery } from '@/client/helpers/use-media-query';
import { useReplaceAddress } from '@/client/helpers/use-replace-address';
import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EveryoneEvent, WeavesV2State } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { WeaveV2EveryoneToolbar } from '../weave-v2-toolbar';

import { EventDetail, PHONE_QUERY } from './event-detail';
import { EVERYONE_PER_PAGE, EveryoneList } from './everyone-list';
import styles from './everyone-view.module.css';
import { neighbourLink } from './period-links';
import { PeriodHeader, PeriodNav } from './period-parts';
import type { WeaveV2Period, WeaveV2Range } from './weave-v2-view';

const text = strings.weavesV2;

export interface EveryoneViewProps {
  /** The release the list was read in. */
  readonly release: number;
  /** The release the address pins, or `null` when it follows the current one. */
  readonly pinned: number | null;
  /**
   * The address as it was opened: the period or years, the lives it named (kept, but they do not
   * narrow the list), the open event and the display choices, with `everyone`.
   */
  readonly state: WeavesV2State;
  /** The period the list is of, with the periods either side of it; none when it is of years. */
  readonly period: WeaveV2Period | null;
  /** The years the list is of, in place of a period. */
  readonly range: WeaveV2Range | null;
  /** The events whose whole date lies inside the window, and the ones that only might, each in time order. */
  readonly certain: readonly EveryoneEvent[];
  readonly maybe: readonly EveryoneEvent[];
  /** The Share button of the toolbar. */
  readonly share: ReactNode;
}

/**
 * Weave v2's list of everyone's events (M94): the toolbar with "Everyone" in place of the lives,
 * the period's or the years' header over the list, and the open event in a pane beside it (a tray
 * on a phone), read as everyone. It keeps the address in step with the open row, as the canvas
 * does. "Back to the weave" is the same window and lives without `everyone`.
 */
export function EveryoneView({
  release,
  pinned,
  state,
  period,
  range,
  certain,
  maybe,
  share,
}: EveryoneViewProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [open, setOpen] = useState<string | null>(state.open ?? null);
  const [revealed, setRevealed] = useState(EVERYONE_PER_PAGE);
  const more = useCallback(() => {
    setRevealed((count) => count + EVERYONE_PER_PAGE);
  }, []);

  // What the address says now: the open event is the view's to change. Everyone's events are
  // always read as everyone, so `as` is not kept.
  const { open: _open, as: _as, ...fixed } = state;
  const now: WeavesV2State = { ...fixed, ...(open === null ? {} : { open }) };
  useReplaceAddress(hrefs.weavesV2(pinned, now));
  // The weave of the same window and lives (or, with none named, the busiest people of the window).
  const { everyone: _everyone, view: _view, eventId: _eventId, ...weave } = fixed;

  const everyRow = [...certain, ...maybe];
  const openAt = everyRow.findIndex((event) => event.id === open);
  const openRow = everyRow[openAt];
  const step = (direction: 1 | -1) => {
    const next = everyRow[openAt + direction];
    if (next !== undefined) {
      // A row not yet revealed is revealed, so the open row is always in the list.
      setRevealed((count) => Math.max(count, openAt + direction + 1));
      setOpen(next.id);
    }
  };
  // Closing hands focus back to the row that was open, which the list does while it is selected.
  const close = () => {
    document.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    setOpen(null);
  };
  const detail =
    openRow === undefined
      ? null
      : {
          release,
          row: {
            eventId: openRow.id,
            title: openRow.title,
            years: openRow.years,
            period: null,
            entityIds: [],
          },
          // The list holds no lives of a weave, so the pane has no people to show before the answer.
          known: { items: [], entities: [], total: 0, nextCursor: null },
          neighbours: [everyRow[openAt - 1], everyRow[openAt + 1]].flatMap((next) =>
            next === undefined ? [] : [next.id],
          ),
          readAs: null,
          passages: 0,
          canStep: { earlier: openAt > 0, later: openAt < everyRow.length - 1 },
        };

  // The header is the period's or the years' own, without the links of the weave's.
  const heading =
    period !== null
      ? { title: period.name, years: period.years }
      : range !== null
        ? { title: <DateLabel {...range.title} />, years: null }
        : null;
  return (
    <>
      <WeaveV2EveryoneToolbar
        release={pinned}
        state={now}
        share={share}
        backHref={hrefs.weavesV2(pinned, weave)}
      />
      <div className={styles.split}>
        <EveryoneList
          certain={certain}
          maybe={maybe}
          revealed={revealed}
          open={open}
          mightFallHeading={fillTemplate(
            range === null ? text.canvas.mightFall : text.canvas.mightFallInYears,
            { count: maybe.length },
          )}
          mightFallLabel={
            range === null ? text.everyone.mightFallRows : text.everyone.mightFallInYearsRows
          }
          header={
            heading === null ? null : (
              <PeriodHeader
                title={heading.title}
                years={heading.years}
                events={certain.length}
                mightFall={maybe.length}
                className={undefined}
              />
            )
          }
          footer={
            period === null ? null : (
              <PeriodNav
                previous={neighbourLink(pinned, state, period.previous)}
                next={neighbourLink(pinned, state, period.next)}
              />
            )
          }
          onOpen={setOpen}
          onMore={more}
        />
        <EventDetail detail={detail} phone={phone} onStep={step} onClose={close} />
      </div>
    </>
  );
}
