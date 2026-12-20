'use client';

import { useEffect } from 'react';
import type { KeyboardEvent, ReactNode, RefObject } from 'react';

import { pointSourcesAt } from '@/shared/editor';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import type { EventResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { IsolatedText } from '../isolated-text';
import { LifeGlyph } from '../life-glyph';
import { Spinner } from '../loading';
import { PersonName } from '../person-name';
import { RichText } from '../rich-text';
import { Sheet } from '../sheet';
import { PANE_PEOPLE, readAsId, usePaneEvent } from '../weave/use-pane-event';

import styles from './event-pane.module.css';
import type { StorylineRow } from './storyline';

const text = strings.weavesV2.pane;

/** What the pane reads of a row: a row of the storyline, or of the list of everyone's events (no lives of the weave in it). */
export type OpenRow = Pick<StorylineRow, 'eventId' | 'title' | 'years' | 'period' | 'entityIds'>;

export interface OpenEventProps {
  readonly release: number;
  /** The open row: its title, date, period and the lives of the weave in it show at once. */
  readonly row: OpenRow;
  /** The life the address says to read as (`as=`), when it takes part in the event. */
  readonly readAs: string | null;
  /** The people of the event the weave already knows (M107): shown at once, until the event's own route answers. */
  readonly known: EventResponse['participants'];
  /** The events the earlier and later buttons go to, which are read ahead once this one has loaded. */
  readonly neighbours: readonly string[];
  /** How many passages are tied to the event. */
  readonly passages: number;
  readonly canStep: { readonly earlier: boolean; readonly later: boolean };
  readonly onStep: (direction: 1 | -1) => void;
  readonly onClose: () => void;
}

/** Where "Read this event" goes: reader v2, as the life the address names or else the first in the event. */
function readHref({ release, row, readAs }: Pick<OpenEventProps, 'release' | 'row' | 'readAs'>) {
  const life = readAsId(readAs, row.entityIds) ?? row.entityIds[0];
  return life === undefined
    ? hrefs.event(release, row.eventId)
    : hrefs.lifeReading(release, life, row.eventId);
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

/** A small round icon button, 28px with a 44px target. */
function RoundButton({
  label,
  path,
  disabled = false,
  onClick,
}: {
  label: string;
  path: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.round}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon path={path} />
    </button>
  );
}

/** The earlier and later buttons. */
function StepButtons({ canStep, onStep }: Pick<OpenEventProps, 'canStep' | 'onStep'>) {
  return (
    <>
      <RoundButton
        label={text.earlier}
        path="M5 12.5l5-5 5 5"
        disabled={!canStep.earlier}
        onClick={() => {
          onStep(-1);
        }}
      />
      <RoundButton
        label={text.later}
        path="M5 7.5l5 5 5-5"
        disabled={!canStep.later}
        onClick={() => {
          onStep(1);
        }}
      />
    </>
  );
}

/**
 * What is at the top: "Selected event" with the close button on its line (and, in the web pane, the
 * earlier and later buttons before it), then the title, the date and period.
 */
function Head({
  row,
  canStep,
  onStep,
  onClose,
  stepsInHead,
}: OpenEventProps & { readonly stepsInHead: boolean }) {
  return (
    <div className={styles.head}>
      <div className={styles.rubricLine}>
        <span className={styles.rubric}>{text.rubric}</span>
        <div className={styles.buttons}>
          {stepsInHead ? <StepButtons canStep={canStep} onStep={onStep} /> : null}
          <RoundButton label={text.close} path="M5 5l10 10M15 5L5 15" onClick={onClose} />
        </div>
      </div>
      <h2 className={styles.title}>
        <IsolatedText>{row.title}</IsolatedText>
      </h2>
      {row.years === null && row.period === null ? null : (
        <p className={styles.when}>
          {row.years === null ? null : <DateLabel {...row.years} />}
          {row.years === null || row.period === null ? null : ' · '}
          {row.period}
        </p>
      )}
    </div>
  );
}

/** The people of the event, the lives of the weave first, then the others the event's route listed. */
function People({ data, row }: { data: EventResponse['participants']; row: OpenRow }) {
  const entities = new Map(data.entities.map((entity) => [entity.id, entity]));
  const place = (id: string) => {
    const at = row.entityIds.indexOf(id);
    return at < 0 ? row.entityIds.length : at;
  };
  const people = data.items
    .flatMap((item) => {
      const entity = entities.get(item.entityId);
      return entity === undefined ? [] : [{ item, entity }];
    })
    .sort((a, b) => place(a.item.entityId) - place(b.item.entityId));
  const drawn = people.filter(({ item }) => row.entityIds.includes(item.entityId)).length;
  const shown = people.slice(0, Math.max(PANE_PEOPLE, drawn));
  if (shown.length === 0) {
    return null;
  }
  return (
    <ul className={styles.people} aria-label={text.people}>
      {shown.map(({ item, entity }, index) => (
        // A life can have the same part twice, so only the position tells the rows apart.
        <li key={index}>
          <span className={styles.avatar}>
            <LifeGlyph
              id={entity.id}
              entityType={entity.type}
              honorificKey={entity.honorificKey}
              avatarKey={entity.avatarKey}
            />
          </span>
          <span className={styles.person}>
            <span className={styles.name}>
              <PersonName entity={entity} />
            </span>
            <span className={styles.part}>
              {item.roleLabel}
              {item.headline === null ? '' : ` · ${item.headline}`}
            </span>
          </span>
        </li>
      ))}
      {data.total > shown.length ? (
        <li className={styles.more}>
          {fillTemplate(text.morePeople, { count: data.total - shown.length })}
        </li>
      ) : null}
    </ul>
  );
}

/** The opening lines of the event's story: its summary, or else the start of its text. */
function Opening({ data, read }: { data: EventResponse['event']; read: string }) {
  if (data.summary !== null) {
    return <p className={styles.lede}>{data.summary}</p>;
  }
  return data.bodyHtml === null ? null : (
    <div className={[styles.lede, styles.start].join(' ')}>
      <RichText html={pointSourcesAt(data.bodyHtml, read)} />
    </div>
  );
}

/**
 * The people and the opening lines. The people the weave knows show at once and the event's own
 * route adds to them, so the head and the first rows stay where they are; the opening lines wait
 * for it, with a small spinner in their place.
 */
function Loaded(props: OpenEventProps) {
  const loaded = usePaneEvent(props.release, props.row.eventId, null, props.neighbours);
  switch (loaded.status) {
    case 'loading':
      return (
        <>
          <People data={props.known} row={props.row} />
          <p className={styles.quiet}>
            <Spinner label={text.loading} />
          </p>
        </>
      );
    case 'failed':
      return (
        <>
          <People data={props.known} row={props.row} />
          <p className={styles.quiet} role="alert">
            {text.failed}{' '}
            <button type="button" className={styles.retry} onClick={loaded.retry}>
              {text.retry}
            </button>
          </p>
        </>
      );
    case 'ready':
      return (
        <>
          <People data={loaded.data.participants} row={props.row} />
          <Opening data={loaded.data.event} read={readHref(props)} />
        </>
      );
  }
}

/** The people, the opening lines and the passage count. */
function Body(props: OpenEventProps) {
  return (
    <>
      <Loaded {...props} />
      {props.passages === 0 ? null : (
        <p className={styles.passages}>{plural(props.passages, text.passages)}</p>
      )}
    </>
  );
}

/** "Read this event", in a new tab. */
function ReadLink(props: OpenEventProps) {
  return (
    <a className={styles.read} href={readHref(props)} target="_blank" rel="noopener">
      {text.read}
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="M8 4H4v12h12v-4M11 4h5v5M16 4l-7 7" />
      </svg>
      <span className="visually-hidden"> {text.newTab}</span>
    </a>
  );
}

/**
 * The open event on the web (M88, design 1b): a pane on the right of the canvas, as high as the
 * canvas, with its own scroll. `paneRef` is the element the bar between them reads the width of;
 * `width` is the width the bar set, or `null` for the starting width. Opening moves focus into the
 * pane, and Escape from inside it closes it.
 */
export function EventPane({
  paneRef,
  width,
  ...props
}: OpenEventProps & {
  readonly paneRef: RefObject<HTMLElement | null>;
  readonly width: number | null;
}) {
  useEffect(() => {
    paneRef.current?.focus();
  }, [paneRef]);
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      props.onClose();
    }
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape from inside the pane closes it
    <aside
      ref={paneRef}
      tabIndex={-1}
      aria-label={text.rubric}
      className={styles.pane}
      style={width === null ? undefined : { width }}
      onKeyDown={closeOnEscape}
    >
      <Head {...props} stepsInHead />
      <Body {...props} />
      <ReadLink {...props} />
    </aside>
  );
}

/**
 * The open event on a phone (M88): the shared `Sheet` as a bottom tray with the same content. Its
 * handle, a tap outside it and Escape close it, as for every sheet. Only Close is at the top. At the
 * bottom, "Read this event" is on the left and the earlier and later buttons are stacked on the
 * right, within reach of a thumb; they stay at the bottom of the tray while it scrolls.
 */
export function EventTray(props: OpenEventProps): ReactNode {
  return (
    <Sheet
      open
      onClose={props.onClose}
      title={props.row.title}
      header={<Head {...props} stepsInHead={false} />}
      headerOnPaper
    >
      <Body {...props} />
      <div className={styles.foot}>
        <ReadLink {...props} />
        <div className={styles.steps}>
          <StepButtons canStep={props.canStep} onStep={props.onStep} />
        </div>
      </div>
    </Sheet>
  );
}
