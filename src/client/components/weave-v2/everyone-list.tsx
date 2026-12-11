'use client';

import { Fragment, useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { useFitBelow } from '@/client/helpers/use-fit-below';
import { honorificKeySchema, honorifics } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import type { EveryoneEvent } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { Honorific } from '../honorific';
import { IsolatedText } from '../isolated-text';
import { ShowMore } from '../show-more';

import styles from './everyone-list.module.css';

const text = strings.weavesV2.everyone;

/** How many rows show before "Show more" (and each time after it), as the page of all lives reveals its rows (M62). */
export const EVERYONE_PER_PAGE = 100;

/** "Muhammad, Khadījah, Abū Bakr and 4 more": an event's first people, then how many were left out. */
function People({ event }: { readonly event: EveryoneEvent }) {
  if (event.names.length === 0) {
    return null;
  }
  return (
    <span className={styles.people}>
      {event.names.map(({ name, honorificKey }, at) => {
        const key = honorificKeySchema.safeParse(honorificKey);
        return (
          <Fragment key={name}>
            {at === 0 ? '' : ', '}
            <IsolatedText>{name}</IsolatedText>
            {key.success ? (
              <>
                {' '}
                <Honorific forms={honorifics[key.data].forms} />
              </>
            ) : null}
          </Fragment>
        );
      })}
      {event.more === 0 ? null : ` ${fillTemplate(text.andMore, { count: event.more })}`}
    </span>
  );
}

/**
 * The list of everyone's events (M94, weave v2's list view): the events of the window whose whole
 * date lies inside (`certain`) in time order, then under a rule the ones that only might fall
 * inside (`maybe`), with their window words ("between 621–623 CE"). Each row is a button that
 * opens the event, and the up and down arrow keys move between rows. The first `revealed` rows
 * show and "Show more" reveals the next page. `header` (the period's or the years' band) and
 * `footer` (the links to the periods either side) are the page's own. The open event shows
 * beside the list in a pane, or in a tray on a phone, which the page draws.
 */
export function EveryoneList({
  certain,
  maybe,
  revealed,
  open,
  mightFallHeading,
  mightFallLabel,
  header,
  footer,
  onOpen,
  onMore,
}: {
  readonly certain: readonly EveryoneEvent[];
  readonly maybe: readonly EveryoneEvent[];
  /** How many rows, counting the certain ones first, are shown. */
  readonly revealed: number;
  /** The open event: its row is selected. */
  readonly open: string | null;
  /** The rule's heading, with the count of `maybe`, and what the list under it is called. */
  readonly mightFallHeading: string;
  readonly mightFallLabel: string;
  readonly header: ReactNode;
  readonly footer: ReactNode;
  readonly onOpen: (eventId: string) => void;
  readonly onMore: () => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  useFitBelow(scroller);

  // The open row is kept in view, so stepping with the pane's buttons never leaves it behind.
  useLayoutEffect(() => {
    scroller.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [open]);

  const shownCertain = certain.slice(0, revealed);
  const shownMaybe = maybe.slice(0, Math.max(0, revealed - certain.length));
  const shown = shownCertain.length + shownMaybe.length;

  const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const at = Number(event.currentTarget.dataset.row);
    const next = scroller.current?.querySelector<HTMLElement>(`[data-row="${String(at + step)}"]`);
    if (step === 0 || next === null || next === undefined) {
      return;
    }
    event.preventDefault();
    next.focus();
  };

  const rowItem = (event: EveryoneEvent, at: number, mightFall: boolean) => (
    <li key={event.id}>
      <button
        type="button"
        className={styles.row}
        data-row={at}
        aria-current={event.id === open ? 'true' : undefined}
        onClick={() => {
          onOpen(event.id);
        }}
        onKeyDown={moveFocus}
      >
        <span className={styles.text}>
          <span className={styles.title}>
            <IsolatedText>{event.title}</IsolatedText>
          </span>
          <People event={event} />
        </span>
        <span className={styles.when}>
          {event.years === null ? null : (
            <>
              {mightFall && event.years.ce.includes('–')
                ? `${strings.weavesV2.canvas.between} `
                : ''}
              <DateLabel {...event.years} />
            </>
          )}
        </span>
      </button>
    </li>
  );

  return (
    <div ref={scroller} className={styles.scroller}>
      {header}
      {certain.length + maybe.length === 0 ? (
        <p className={styles.empty}>{text.empty}</p>
      ) : (
        <>
          {shownCertain.length === 0 ? null : (
            <ol className={styles.rows} aria-label={text.rows}>
              {shownCertain.map((event, at) => rowItem(event, at, false))}
            </ol>
          )}
          {shownMaybe.length === 0 ? null : (
            <>
              <h3 className={styles.mightFall}>{mightFallHeading}</h3>
              <ol className={styles.rows} aria-label={mightFallLabel}>
                {shownMaybe.map((event, at) => rowItem(event, certain.length + at, true))}
              </ol>
            </>
          )}
          {shown < certain.length + maybe.length ? (
            <div className={styles.more}>
              <ShowMore rows={shown} onMore={onMore}>
                {text.showMore}
              </ShowMore>
            </div>
          ) : null}
        </>
      )}
      {footer}
    </div>
  );
}
