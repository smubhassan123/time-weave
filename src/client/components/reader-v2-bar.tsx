'use client';

import { useEffect, useState } from 'react';

import { useBarHidden } from '@/client/reader/use-bar-hidden';
import { fillTemplate } from '@/shared/helpers';
import { strings } from '@/shared/strings';

import { InThisLife } from './in-this-life';
import type { InThisLifeProps } from './in-this-life';
import styles from './reader-v2-bar.module.css';
import type { ReadingTurns } from './reading-article';
import { Sheet } from './sheet';
import { TurnArrow } from './turn-arrow';

const SHEET_ID = 'reader-v2-life';

const earlier = strings.weave.pane;
const text = strings.reading.v2.life;

/**
 * The reading bar at the foot of a phone's screen in reader v2 (M104), in place of the tab bar:
 * a round ‹ to the earlier event, the place in the life, and a round › to the later one, each
 * within reach of a thumb. The place opens the "In this life" card as a `Sheet`. The bar slides
 * away while the story is scrolled down and comes back on a scroll up, at the end and on a short
 * page; from 720px it is not shown. The sheet belongs to the event it was opened on, so turning
 * the page closes it.
 */
export function ReaderV2Bar({
  life,
  turns,
}: {
  readonly life: InThisLifeProps;
  readonly turns: ReadingTurns;
}) {
  const { currentId, position, total } = life;
  const [openFor, setOpenFor] = useState<string | null>(null);
  const open = openFor === currentId;
  const hidden = useBarHidden();

  useEffect(() => {
    if (!open) {
      return;
    }
    // The sheet opens with the event being read in view, not at the top of a long list.
    document
      .getElementById(SHEET_ID)
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ block: 'center' });
  }, [open]);

  return (
    <>
      <nav className={styles.bar} data-hidden={hidden} aria-label={strings.reading.bar.controls}>
        <TurnArrow
          href={turns.previous?.href ?? null}
          label={
            turns.previous === null
              ? earlier.noEarlierEvent
              : fillTemplate(earlier.earlierEvent, { title: turns.previous.title })
          }
          className={styles.arrow}
        >
          ‹
        </TurnArrow>
        <button
          type="button"
          className={styles.place}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={SHEET_ID}
          onClick={() => {
            setOpenFor(currentId);
          }}
        >
          {fillTemplate(text.open, { position, total })}
        </button>
        <TurnArrow
          href={turns.next?.href ?? null}
          label={
            turns.next === null
              ? earlier.noLaterEvent
              : fillTemplate(earlier.laterEvent, { title: turns.next.title })
          }
          className={styles.arrow}
        >
          ›
        </TurnArrow>
      </nav>
      <Sheet
        id={SHEET_ID}
        open={open}
        onClose={() => {
          setOpenFor(null);
        }}
        title={text.heading}
      >
        {open ? <InThisLife {...life} hideHeading /> : null}
      </Sheet>
    </>
  );
}
