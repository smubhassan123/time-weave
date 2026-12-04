'use client';

import { fillTemplate } from '@/shared/helpers';
import type { ComparisonResponse, CrossSectionAt } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';

import { PIGMENTS } from './layout';
import type { PlacedMark } from './layout';
import type { Nearest, OnTheLine } from './reading-line';
import styles from './reading-panel.module.css';
import { cursorWords, eraWords, lifeLines } from './reading-words';
import type { CrossSectionState } from './use-cross-section';
import { Dates, Name } from './weave-canvas';
import type { WeaveLifeView } from './weave-canvas';

const text = strings.weave.reading;

export interface ReadingPanelProps {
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
            <Dates {...cursorMark.words} />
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

/** What crosses the line, or with nothing on it the nearest events above and below. */
function Crossing({
  onLine,
  nearest,
  onPick,
}: Pick<ReadingPanelProps, 'onLine' | 'nearest' | 'onPick'>) {
  const items = [
    ...onLine.map(({ mark, crossing }) => ({
      mark,
      arrow: '•',
      note: crossing === 'possibly' ? text.possiblyOnLine : null,
    })),
    ...(onLine.length > 0
      ? []
      : [
          ...(nearest.above === null
            ? []
            : [{ mark: nearest.above, arrow: '↑', note: text.above }]),
          ...(nearest.below === null
            ? []
            : [{ mark: nearest.below, arrow: '↓', note: text.below }]),
        ]),
  ];
  const heading =
    onLine.length > 0 ? text.onLine : items.length > 0 ? text.nothingOnLine : text.nothingDrawn;
  return (
    <section className={styles.near} aria-label={heading}>
      <h3 className={styles.label}>{heading}</h3>
      {items.map(({ mark, arrow, note }) => (
        <button
          key={mark.eventId}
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
              <Dates {...mark.words} />
              {note === null ? null : ` · ${note}`}
            </span>
          </span>
        </button>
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
  const { lives, comparison, at, answer, cursorMark, onLine, nearest, onPick, canStep, onStep } =
    props;
  const era = answer.status === 'ready' ? eraWords(answer.data) : null;
  return (
    <div className={styles.panel} role="region" aria-label={text.heading} aria-live="polite">
      <Moment at={at} cursorMark={cursorMark} era={era} />
      <Lives lives={lives} comparison={comparison} at={at} answer={answer} />
      <Crossing onLine={onLine} nearest={nearest} onPick={onPick} />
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
