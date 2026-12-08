'use client';

import { useEffect, useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { pointSourcesAt } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EventResponse, ParticipantEntity } from '@/shared/model';
import { strings } from '@/shared/strings';

import { ArabicText } from '../arabic-text';
import { DateLabel } from '../date-label';
import { IsolatedText } from '../isolated-text';
import { PersonName } from '../person-name';
import { Passages } from '../reading-article';
import { RichText } from '../rich-text';
import { Sheet } from '../sheet';

import { PIGMENTS } from './layout';
import type { PlacedMark } from './layout';
import { usePaneEvent } from './use-pane-event';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';
import styles from './weave-pane.module.css';

const text = strings.weave.pane;

/** How many of the others the pane lists before it points to the full story. */
const ROWS_SHOWN = 6;

export interface WeavePaneProps {
  readonly release: number;
  /** The event being read: its title and date come from the weave, so the plate shows at once. */
  readonly mark: PlacedMark;
  readonly lives: readonly WeaveLifeView[];
  /** The lane of the life the event is read as, or `null` for everyone. */
  readonly perspective: number | null;
  /** The lives of the weave that are not in the event, and where each was then in words (FU-84). */
  readonly absent: readonly { readonly lane: number; readonly words: string }[];
  /** A full sheet over the weave (a phone) rather than a pane beside it. */
  readonly sheet: boolean;
  readonly previous: PlacedMark | null;
  readonly next: PlacedMark | null;
  readonly onPerspective: (lane: number | null) => void;
  readonly onStep: (direction: 1 | -1) => void;
  readonly onClose: () => void;
}

const pigmentClass = (lane: number) => styles[`p${String((lane % PIGMENTS) + 1)}`] ?? '';

function Dot({ lane }: { lane: number | null }) {
  return (
    <span
      className={[styles.dot, lane === null ? styles.neutral : pigmentClass(lane)].join(' ')}
      aria-hidden="true"
    />
  );
}

/** The lives of the weave that take part in the event, to read it as one of them. */
function ReadingAs({
  mark,
  lives,
  perspective,
  onPerspective,
}: Pick<WeavePaneProps, 'mark' | 'lives' | 'perspective' | 'onPerspective'>) {
  return (
    <div className={styles.readingAs} role="group" aria-label={strings.reading.readAs.label}>
      <span className={styles.label}>{text.readingAs}</span>
      <button
        type="button"
        aria-pressed={perspective === null}
        onClick={() => {
          onPerspective(null);
        }}
      >
        {strings.reading.readAs.everyone}
      </button>
      {mark.sharedWith.map((lane) => {
        const life = lives[lane];
        return life === undefined ? null : (
          <button
            key={lane}
            type="button"
            aria-pressed={perspective === lane}
            onClick={() => {
              onPerspective(lane);
            }}
          >
            <Dot lane={lane} />
            <Name life={life} />
          </button>
        );
      })}
    </div>
  );
}

/** The part of the life the event is read as, ahead of everything else. */
function Lead({
  data,
  lane,
  lives,
  read,
}: {
  data: EventResponse;
  lane: number;
  lives: readonly WeaveLifeView[];
  read: string;
}) {
  const life = lives[lane];
  if (life === undefined || data.perspective === null) {
    return null;
  }
  return data.perspective.participations.map((part, index) => (
    // A life can have the same role and headline twice, so only the position tells the parts apart.
    <div key={index} className={styles.lead}>
      <span className={styles.leadWho}>
        <Dot lane={lane} />
        <span>
          <Name life={life} /> · {part.roleLabel}
        </span>
      </span>
      {part.headline === null ? null : <span className={styles.leadHeadline}>{part.headline}</span>}
      {part.narrativeHtml === null ? null : (
        <RichText html={pointSourcesAt(part.narrativeHtml, read)} />
      )}
    </div>
  ));
}

/** Who else is in the event, a few rows, with a pointer to the rest. */
function Others({ data, lives }: { data: EventResponse; lives: readonly WeaveLifeView[] }) {
  const id = useId();
  const { items, entities, total } = data.participants;
  const byId = new Map<string, ParticipantEntity>(entities.map((entity) => [entity.id, entity]));
  const shown = items.slice(0, ROWS_SHOWN);
  if (shown.length === 0) {
    return null;
  }
  return (
    <section className={styles.others} aria-labelledby={`${id}-others`}>
      <h3 id={`${id}-others`} className={styles.label}>
        {data.perspective === null ? text.everyone : text.others}
      </h3>
      <ul>
        {shown.map((item) => {
          const entity = byId.get(item.entityId);
          const lane = lives.findIndex((life) => life.id === item.entityId);
          return entity === undefined ? null : (
            <li key={`${item.entityId}-${item.role}`}>
              <Dot lane={lane < 0 ? null : lane} />
              <span>
                <b>
                  <PersonName entity={entity} />
                </b>{' '}
                <span className={styles.role}>· {item.roleLabel}</span>
                {item.headline === null ? null : (
                  <>
                    <br />
                    <span className={styles.part}>{item.headline}</span>
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {total > shown.length ? (
        <p className={styles.more}>{fillTemplate(text.more, { count: total - shown.length })}</p>
      ) : null}
    </section>
  );
}

/** The lives of the weave that took no part in the event, each with where it was then. */
function Absent({
  absent,
  lives,
}: {
  absent: WeavePaneProps['absent'];
  lives: readonly WeaveLifeView[];
}) {
  const id = useId();
  if (absent.length === 0) {
    return null;
  }
  return (
    <section className={styles.others} aria-labelledby={`${id}-absent`}>
      <h3 id={`${id}-absent`} className={styles.label}>
        {text.absent}
      </h3>
      <ul>
        {absent.map(({ lane, words }) => {
          const life = lives[lane];
          return life === undefined ? null : (
            <li key={lane}>
              <Dot lane={lane} />
              <span>
                <b>
                  <Name life={life} />
                </b>{' '}
                <span className={styles.role}>· {words}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The pane lists no sources, so a citation in its text opens them on the reading page, `read`. */
function Story({ data, read }: { data: EventResponse; read: string }) {
  const id = useId();
  const { bodyHtml, summary } = data.event;
  if (bodyHtml === null && summary === null) {
    return null;
  }
  return (
    <section className={styles.story} aria-labelledby={`${id}-story`}>
      <h3 id={`${id}-story`} className={styles.label}>
        {strings.reading.event.heading}
      </h3>
      {bodyHtml === null ? <p>{summary}</p> : <RichText html={pointSourcesAt(bodyHtml, read)} />}
    </section>
  );
}

/**
 * An event opened from the weave (W4, M6): a pane beside the weave on the web, a full sheet over
 * it on a phone. The title and date show from the weave at once; the story, the part of the life
 * it is read as, and who else took part load from the event's own route. ‹ and › step to the
 * neighbouring events of the weave without closing it.
 */
export function WeavePane(props: WeavePaneProps) {
  const { release, mark, lives, perspective, absent, sheet, previous, next, onStep, onClose } =
    props;
  const life = perspective === null ? undefined : lives[perspective];
  const loaded = usePaneEvent(release, mark.eventId, life?.id ?? null);
  const root = useRef<HTMLDivElement>(null);
  // Escape closes only while focus is in the pane, so it never closes under another dialog.
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose();
    }
  };

  // Opening moves the reader into the pane; closing hands focus back to the mark (the weave).
  useEffect(() => {
    root.current?.focus();
  }, []);

  const read =
    life === undefined
      ? hrefs.event(release, mark.eventId)
      : hrefs.lifeReading(release, life.id, mark.eventId);
  const sources =
    loaded.status === 'ready'
      ? new Set(
          [
            ...loaded.data.event.sources,
            ...(loaded.data.perspective?.participations.flatMap((part) => part.sources) ?? []),
          ].map((source) => source.id),
        ).size
      : 0;

  let body: ReactNode;
  switch (loaded.status) {
    case 'loading':
      body = (
        <p className={styles.quiet} role="status">
          {text.loading}
        </p>
      );
      break;
    case 'failed':
      body = (
        <p className={styles.quiet} role="alert">
          {text.failed}{' '}
          <button type="button" className={styles.retry} onClick={loaded.retry}>
            {text.retry}
          </button>
        </p>
      );
      break;
    case 'ready':
      body = (
        <>
          {perspective === null ? null : (
            <Lead data={loaded.data} lane={perspective} lives={lives} read={read} />
          )}
          {sheet ? <Others data={loaded.data} lives={lives} /> : null}
          {sheet && sources > 0 ? (
            <a className={styles.sources} href={read}>
              <span className={styles.label}>{text.sources}</span>
              <span>{plural(sources, text.sourceCount)}</span>
              <span aria-hidden="true">›</span>
            </a>
          ) : null}
          <Story data={loaded.data} read={read} />
          <Passages release={release} passages={loaded.data.event.passages} />
          {sheet ? null : <Others data={loaded.data} lives={lives} />}
          <Absent absent={absent} lives={lives} />
        </>
      );
      break;
  }

  /** ‹ Earlier and Later › beside the pane's "Read the full story". */
  const step = (direction: 1 | -1, target: PlacedMark | null) => (
    <button
      type="button"
      disabled={target === null}
      onClick={() => {
        onStep(direction);
      }}
    >
      {direction === -1 ? text.earlier : text.later}
    </button>
  );
  /** A sheet's round ‹ and ›, each named by the event it steps to, so that no title is cut. */
  const roundStep = (direction: 1 | -1, target: PlacedMark | null) => {
    const earlier = direction === -1;
    const label = fillTemplate(earlier ? text.earlierEvent : text.laterEvent, {
      title: target?.title ?? '',
    });
    return (
      <button
        type="button"
        className={styles.round}
        disabled={target === null}
        aria-label={target === null ? (earlier ? text.noEarlierEvent : text.noLaterEvent) : label}
        onClick={() => {
          onStep(direction);
        }}
      >
        <span aria-hidden="true">{earlier ? '‹' : '›'}</span>
      </button>
    );
  };
  const readLink = (
    <a className={styles.read} href={read}>
      {sheet ? text.readInFull : text.readFull}
    </a>
  );
  const titleAr = loaded.status === 'ready' ? loaded.data.event.titleAr : null;
  const plate = (
    <div className={styles.plate}>
      <button
        type="button"
        className={styles.close}
        aria-label={sheet ? text.back : text.close}
        onClick={onClose}
      >
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M2 2 L10 10 M10 2 L2 10" />
        </svg>
      </button>
      {titleAr === null ? null : (
        <span className={styles.arabic}>
          <ArabicText>{titleAr}</ArabicText>
        </span>
      )}
      <h2 className={styles.title}>
        <IsolatedText>{mark.title}</IsolatedText>
      </h2>
      <span className={styles.date}>
        <DateLabel {...mark.words} />
      </span>
    </div>
  );
  const readingAs = (
    <ReadingAs
      mark={mark}
      lives={lives}
      perspective={perspective}
      onPerspective={props.onPerspective}
    />
  );

  // A new event is read from its top, not from where the last one was scrolled to.
  const sheetBody = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (sheetBody.current !== null) {
      sheetBody.current.scrollTop = 0;
    }
  }, [mark.eventId]);

  return sheet ? (
    <Sheet
      open
      tall
      onClose={onClose}
      title={mark.title}
      header={plate}
      bodyRef={sheetBody}
      footer={
        <div className={styles.sheetFooter}>
          {roundStep(-1, previous)}
          {readLink}
          {roundStep(1, next)}
        </div>
      }
    >
      {readingAs}
      {body}
    </Sheet>
  ) : (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from inside the pane closes it
    <aside
      ref={root}
      tabIndex={-1}
      aria-label={text.label}
      className={styles.pane}
      onKeyDown={closeOnEscape}
    >
      {plate}
      <div className={styles.body}>
        {readingAs}
        {body}
      </div>
      <div className={styles.footer}>
        {readLink}
        <div className={styles.steps}>
          {step(-1, previous)}
          {step(1, next)}
        </div>
      </div>
    </aside>
  );
}
