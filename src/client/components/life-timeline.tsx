import type { DateWords } from '@/shared/calendar';
import { fillTemplate } from '@/shared/helpers';
import type { TimelineSegment } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from './date-label';
import styles from './life-timeline.module.css';

const text = strings.reading;

export interface LifeTimelineProps {
  /** The life's chapters with events, then the events in none, as `lifeTimeline` gives them. */
  readonly segments: readonly TimelineSegment[];
  readonly chapters: readonly { readonly id: string; readonly title: string }[];
  /** The event being read: where it is in the reading order, and its years when it has any. */
  readonly here: {
    readonly position: number;
    readonly total: number;
    readonly years: DateWords | null;
  };
}

/** The chapter a segment is, or `null` for the events in none; those are named only beside chapters. */
function chapterOf(props: LifeTimelineProps, segment: TimelineSegment): string | null {
  return props.chapters.find((chapter) => chapter.id === segment.chapterId)?.title ?? null;
}

/** The words a screen reader gets for where the event is: its place in the order, and its chapter. */
function progressLabel(props: LifeTimelineProps): string {
  const chapter = props.segments.find((segment) => segment.current);
  const title = chapter === undefined ? null : chapterOf(props, chapter);
  return fillTemplate(title === null ? text.bar.progressNoChapter : text.bar.progress, {
    position: props.here.position,
    total: props.here.total,
    chapter: title ?? '',
  });
}

/**
 * "Where this sits in the life" (W2): the chapters of the life one under another, each as tall as
 * the events it holds, with a dot where the event being read stands in its chapter. It shows
 * which chapter the event is in, never a date the release does not have, so an undated event is
 * in the last band with the others no chapter holds.
 */
export function WhereItSits(props: LifeTimelineProps) {
  const { segments, here } = props;
  const named = segments.some((segment) => chapterOf(props, segment) !== null);
  return (
    <section className={styles.section} aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className={styles.heading}>
        {text.timeline.heading}
      </h2>
      <ol className={styles.track}>
        {segments.map((segment) => {
          const title = chapterOf(props, segment) ?? (named ? text.contents.otherEvents : null);
          return (
            <li
              key={segment.chapterId ?? 'none'}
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
      <p className={styles.note}>{text.timeline.note}</p>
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
          key={segment.chapterId ?? 'none'}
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
