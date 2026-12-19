import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import type { HeadingKind, TimelineSegment } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './life-timeline.module.css';

const text = strings.reading;

export interface LifeTimelineProps {
  /** The life's headings with events, then the events in none, as `lifeTimeline` gives them. */
  readonly segments: readonly TimelineSegment[];
  /** What the segments are: chapters of the life, or periods of history for a life with none. */
  readonly kind: HeadingKind;
  readonly headings: readonly { readonly id: string; readonly title: string }[];
  /** The event being read: where it is in the reading order, its years when it has any, and its period. */
  readonly here: {
    readonly position: number;
    readonly total: number;
    readonly years: DateWords | null;
    /** The title of the period the event is in, or `null` when no period holds it. */
    readonly period: string | null;
  };
}

/** The heading a segment is, or `null` for the events in none; those are named only beside headings. */
function headingOf(props: LifeTimelineProps, segment: TimelineSegment): string | null {
  return props.headings.find((heading) => heading.id === segment.headingId)?.title ?? null;
}

/**
 * Where the event being read is, in words: its period, and its chapter when the segments are
 * chapters ("The Medinan period › Ali in Medina"), whichever of the two it has. A life read by
 * its periods names the period as the segment does, so `null` when the event has none.
 */
function placeOf(props: LifeTimelineProps, segment: TimelineSegment): string | null {
  const chapter = props.kind === 'chapter' ? headingOf(props, segment) : null;
  const { period } = props.here;
  return period !== null && chapter !== null
    ? fillTemplate(text.timeline.placeInChapter, { period, chapter })
    : (period ?? chapter);
}

/** The words a screen reader gets for where the event is: its place in the order, and its heading. */
function progressLabel(props: LifeTimelineProps): string {
  const current = props.segments.find((segment) => segment.current);
  const title = current === undefined ? null : headingOf(props, current);
  return fillTemplate(title === null ? text.bar.progressNoChapter : text.bar.progress, {
    position: props.here.position,
    total: props.here.total,
    chapter: title ?? '',
  });
}

/**
 * "Where this sits in the life" (W2): the chapters of the life (or its periods of history, when it
 * has no chapters) one under another, each as tall as the events it holds, with a dot where the
 * event being read stands in its segment. The segment the event is in names its place: its period,
 * and its chapter. It never shows a date the release does not have, so an undated event is in the
 * last band with the others no heading holds.
 */
export function WhereItSits(props: LifeTimelineProps) {
  const { segments, here } = props;
  const named = segments.some((segment) => headingOf(props, segment) !== null);
  const otherEvents =
    props.kind === 'period' ? text.contents.notInPeriod : text.contents.otherEvents;
  return (
    <section className={styles.section} aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className={styles.heading}>
        {text.timeline.heading}
      </h2>
      <ol className={styles.track}>
        {segments.map((segment) => {
          const title =
            (segment.current ? placeOf(props, segment) : null) ??
            headingOf(props, segment) ??
            (named ? otherEvents : null);
          return (
            <li
              key={segment.headingId ?? 'none'}
              className={styles.band}
              style={{ flexGrow: segment.events }}
              {...(segment.current ? { 'aria-current': 'location' as const } : {})}
            >
              <span
                className={[styles.strip, segment.current ? styles.stripHere : ''].join(' ')}
                aria-hidden="true"
              >
                {segment.here === null ? null : (
                  <span className={styles.dot} style={{ top: `${String(segment.here * 100)}%` }} />
                )}
              </span>
              <span className={styles.words}>
                {title === null ? null : <span className={styles.chapter}>{title}</span>}
                {segment.current ? (
                  <b className={styles.you}>
                    {text.timeline.here}
                    {here.years === null ? null : (
                      <>
                        {' · '}
                        <DateLabel {...here.years} />
                      </>
                    )}
                  </b>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={styles.note}>
        {props.kind === 'period' ? text.timeline.notePeriods : text.timeline.note}
      </p>
    </section>
  );
}

/**
 * The thin slider of the phone's bar (M2): the same segments in a row, with a dot where the
 * event is. A picture of progress, so it is one image with its words, not a control.
 */
export function ProgressSlider(props: LifeTimelineProps) {
  return (
    <div className={styles.slider} role="img" aria-label={progressLabel(props)}>
      {props.segments.map((segment) => (
        <span
          key={segment.headingId ?? 'none'}
          className={[styles.part, segment.current ? styles.partHere : ''].join(' ')}
          style={{ flexGrow: segment.events }}
        >
          {segment.here === null ? null : (
            <span className={styles.dotAcross} style={{ left: `${String(segment.here * 100)}%` }} />
          )}
        </span>
      ))}
    </div>
  );
}
