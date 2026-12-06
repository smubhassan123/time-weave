'use client';

import Link from 'next/link';

import { fillTemplate } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { ComparisonResponse, CrossSectionAt } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { IsolatedText } from '../isolated-text';

import type { MomentPassage } from './bands';
import { PIGMENTS } from './layout';
import type { PlacedMark } from './layout';
import { orderOnLine } from './reading-line';
import type { Nearest, OnTheLine } from './reading-line';
import styles from './reading-panel.module.css';
import { cursorWords, eraWords, lifeLines } from './reading-words';
import type { CrossSectionState } from './use-cross-section';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';

const text = strings.weave.reading;

/** How many passages the panel lists before it says how many more there are. */
const PASSAGES_SHOWN = 6;

export interface ReadingPanelProps {
  readonly release: number;
  /** The passages revealed or said at the moment: those whose event, or era, could fall in it. */
  readonly passages: readonly MomentPassage[];
  readonly lives: readonly WeaveLifeView[];
  readonly comparison: ComparisonResponse;
  /** Where the line is, as the cross-section is asked it; `null` before the line is measured. */
  readonly at: CrossSectionAt | null;
  readonly answer: CrossSectionState;
  /** The mark of the event the line is on, when the cursor is an event. */
  readonly cursorMark: PlacedMark | null;
  readonly onLine: readonly OnTheLine[];
  readonly nearest: Nearest;
  /** Moves the line to an event of the list. */
  readonly onPick: (mark: PlacedMark) => void;
  readonly canStep: { readonly earlier: boolean; readonly later: boolean };
  readonly onStep: (direction: 1 | -1) => void;
}

const pigmentClass = (lane: number) => styles[`p${String((lane % PIGMENTS) + 1)}`] ?? '';

/** The moment the line is at, in words, and the period it is in. */
function Moment({
  at,
  cursorMark,
  era,
}: Pick<ReadingPanelProps, 'at' | 'cursorMark'> & { era: string | null }) {
  const words = at === null ? null : cursorWords(at);
  return (
    <div className={styles.moment}>
      <h2 className={styles.kicker}>{text.heading}</h2>
      {at?.kind === 'event' && cursorMark !== null ? (
        <>
          <span className={styles.when}>
            {fillTemplate(text.atEvent, { title: cursorMark.title })}
          </span>
          <span className={styles.sub}>
            <DateLabel {...cursorMark.words} />
          </span>
        </>
      ) : words === null ? null : (
        <span className={styles.when}>
          <DateLabel {...words} />
        </span>
      )}
      {at?.kind === 'span' ? <span className={styles.sub}>{text.duringYear}</span> : null}
      {era === null ? null : <span className={styles.sub}>{era}</span>}
    </div>
  );
}

/** Who was alive at the moment, one row for each life of the weave. */
function Lives({
  lives,
  comparison,
  at,
  answer,
}: Pick<ReadingPanelProps, 'lives' | 'comparison' | 'at' | 'answer'>) {
  switch (answer.status) {
    case 'idle':
      return null;
    case 'loading':
      return (
        <p className={styles.quiet} role="status">
          {text.loading}
        </p>
      );
    case 'failed':
      return (
        <p className={styles.quiet} role="alert">
          {text.failed}{' '}
          <button type="button" className={styles.retry} onClick={answer.retry}>
            {text.retry}
          </button>
        </p>
      );
    case 'ready': {
      if (at === null) {
        return null;
      }
      return (
        <ul className={styles.lives}>
          {lifeLines(answer.data, comparison, at).map((line) => {
            const lane = lives.findIndex((life) => life.id === line.entityId);
            const life = lives[lane];
            return life === undefined ? null : (
              <li key={line.entityId} className={[styles.life, pigmentClass(lane)].join(' ')}>
                <span className={styles.bar} aria-hidden="true" />
                <span className={styles.lifeText}>
                  <span className={styles.name}>
                    <Name life={life} />
                  </span>
                  <span>{line.words}</span>
                </span>
              </li>
            );
          })}
        </ul>
      );
    }
  }
}

/** The verses revealed and hadith said at the moment, each linking to its page. */
function Passages({ release, passages }: Pick<ReadingPanelProps, 'release' | 'passages'>) {
  if (passages.length === 0) {
    return null;
  }
  const shown = passages.slice(0, PASSAGES_SHOWN);
  return (
    <section className={styles.near} aria-label={text.passages.heading}>
      <h3 className={styles.label}>{text.passages.heading}</h3>
      <ul className={styles.passages}>
        {shown.map((passage) => (
          <li key={passage.id}>
            <Link
              href={hrefs.passage(release, passage.id)}
              aria-label={fillTemplate(text.passages.open, { reference: passage.referenceText })}
            >
              <IsolatedText>{passage.referenceText}</IsolatedText>
            </Link>
            <span className={styles.itemDate}> · {passage.placedAt}</span>
          </li>
        ))}
      </ul>
      {passages.length > shown.length ? (
        <p className={styles.quiet}>
          {fillTemplate(text.passages.more, { count: passages.length - shown.length })}
        </p>
      ) : null}
    </section>
  );
}

/** One event of the lists under the line: its title and date, and a button that moves the line to it. */
function EventItem({
  mark,
  arrow,
  note,
  onPick,
}: {
  mark: PlacedMark;
  arrow: string;
  note: string | null;
  onPick: (mark: PlacedMark) => void;
}) {
  return (
    <button
      type="button"
      className={styles.item}
      onClick={() => {
        onPick(mark);
      }}
    >
      <span className={styles.arrow} aria-hidden="true">
        {arrow}
      </span>
      <span className={styles.itemText}>
        <span className={styles.itemTitle}>{mark.title}</span>
        <span className={styles.itemDate}>
          <DateLabel {...mark.words} />
          {note === null ? null : ` · ${note}`}
        </span>
      </span>
    </button>
  );
}

/**
 * What crosses the line, narrowest window first, with the events that only possibly cross it
 * folded under their own count; with nothing certain on it, the nearest events above and below.
 */
function Crossing({
  onLine,
  nearest,
  onPick,
}: Pick<ReadingPanelProps, 'onLine' | 'nearest' | 'onPick'>) {
  const { certain, possible } = orderOnLine(onLine);
  const around =
    certain.length > 0
      ? []
      : [
          ...(nearest.above === null
            ? []
            : [{ mark: nearest.above, arrow: '↑', note: text.above }]),
          ...(nearest.below === null
            ? []
            : [{ mark: nearest.below, arrow: '↓', note: text.below }]),
        ];
  const heading =
    certain.length > 0 || possible.length > 0
      ? text.onLine
      : around.length > 0
        ? text.nothingOnLine
        : text.nothingDrawn;
  return (
    <section className={styles.near} aria-label={heading}>
      <h3 className={styles.label}>{heading}</h3>
      {certain.map(({ mark }) => (
        <EventItem key={mark.eventId} mark={mark} arrow="•" note={null} onPick={onPick} />
      ))}
      {possible.length === 0 ? null : (
        <details className={styles.possibly}>
          <summary>{fillTemplate(text.possiblyGroup, { count: possible.length })}</summary>
          {possible.map(({ mark }) => (
            <EventItem key={mark.eventId} mark={mark} arrow="•" note={null} onPick={onPick} />
          ))}
        </details>
      )}
      {around.map(({ mark, arrow, note }) => (
        <EventItem key={mark.eventId} mark={mark} arrow={arrow} note={note} onPick={onPick} />
      ))}
    </section>
  );
}

/**
 * "At the reading line" (W3): who was alive at the moment the red line marks, in words (plan
 * 9.3), what crosses the line or, with nothing on it, the nearest events above and below, and
 * Earlier and Later to walk the events one at a time. It stands where the open event's pane
 * stands, and gives way to it.
 */
export function ReadingPanel(props: ReadingPanelProps) {
  const {
    release,
    passages,
    lives,
    comparison,
    at,
    answer,
    cursorMark,
    onLine,
    nearest,
    onPick,
    canStep,
    onStep,
  } = props;
  const era = answer.status === 'ready' ? eraWords(answer.data) : null;
  return (
    <div className={styles.panel} role="region" aria-label={text.heading} aria-live="polite">
      <Moment at={at} cursorMark={cursorMark} era={era} />
      <Lives lives={lives} comparison={comparison} at={at} answer={answer} />
      <Crossing onLine={onLine} nearest={nearest} onPick={onPick} />
      <Passages release={release} passages={passages} />
      <p className={styles.hint}>{text.hint}</p>
      <div className={styles.steps}>
        <button
          type="button"
          aria-label={text.earlierLabel}
          disabled={!canStep.earlier}
          onClick={() => {
            onStep(-1);
          }}
        >
          {text.earlier}
        </button>
        <button
          type="button"
          aria-label={text.laterLabel}
          disabled={!canStep.later}
          onClick={() => {
            onStep(1);
          }}
        >
          {text.later}
        </button>
      </div>
    </div>
  );
}
