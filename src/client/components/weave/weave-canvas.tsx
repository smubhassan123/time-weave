'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import type { CSSProperties, MouseEvent, Ref, UIEvent } from 'react';

import type { DateWords } from '@/shared/calendar';
import { fillTemplate, plural } from '@/shared/helpers';
import { hrefs } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { IsolatedText } from '../isolated-text';

import type { Group } from './aggregate';
import { clearOf } from './crowd';
import { noteWords } from './date-words';
import { xAt } from './drift';
import { focusOrder } from './focus-order';
import { LANE_UNITS, PIGMENTS, labelBox } from './layout';
import type {
  Band,
  BandLayout,
  BandMark,
  BandSpan,
  LaneLayout,
  PlacedMark,
  Range,
  WeaveLayout,
} from './layout';
import type { MarkShape } from './marks';
import type { Crossing } from './reading-line';
import { visibleSlice } from './virtual';
import type { View } from './virtual';
import styles from './weave-canvas.module.css';
import { Name } from './weave-names';
import type { WeaveLifeView } from './weave-names';

const text = strings.weave;

/** A mark of the weave: one event in one life's lane. */
export interface MarkKey {
  readonly eventId: string;
  readonly laneIndex: number;
}

/** CSS custom properties are not in `CSSProperties`; this is the one place that says so. */
const vars = (values: Record<`--${string}`, string | number>): CSSProperties => values;

const px = (value: number) => `${String(Math.round(value * 100) / 100)}px`;

const SHAPE_CLASS = {
  'known-day': styles.knownDay,
  'known-period': styles.knownPeriod,
  between: styles.between,
  after: styles.after,
  before: styles.before,
  span: styles.span,
  'uncertain-span': styles.uncertainSpan,
} as const;

/** The names of the other lives in an event, for the words of a mark (all of them in one stream). */
const othersOf = (placed: PlacedMark, lives: readonly WeaveLifeView[], merged: boolean) =>
  placed.sharedWith
    .filter((index) => merged || index !== placed.laneIndex)
    .map((index) => lives[index]?.name ?? '');

/** What a mark says in words for a reader who cannot see it, in both calendars (never by colour alone). */
function MarkWords({
  placed,
  lives,
  life,
  merged,
  current,
  crossing,
  tagged,
}: {
  placed: PlacedMark;
  lives: readonly WeaveLifeView[];
  life: WeaveLifeView;
  merged: boolean;
  current: boolean;
  crossing: Crossing | null;
  tagged: boolean;
}) {
  const others = othersOf(placed, lives, merged);
  const sentences = [
    ...(placed.roleLabel === '' ? [] : [fillTemplate(text.words.role, { role: placed.roleLabel })]),
    ...(others.length === 0
      ? []
      : [fillTemplate(text.words.sharedWith, { names: others.join(', ') })]),
    ...noteWords(placed.mark),
    ...(placed.openTop ? [text.open.earlier] : []),
    ...(placed.openBottom ? [text.open.later] : []),
    ...(crossing === null
      ? []
      : [crossing === 'definitely' ? text.words.onLine : text.words.possiblyOnLine]),
    ...(current ? [text.current] : []),
    ...(tagged ? [text.bands.marker] : []),
  ];
  return (
    <span className="visually-hidden">
      {merged ? null : (
        <>
          <Name life={life} />:{' '}
        </>
      )}
      {placed.title}. <DateLabel {...placed.words} />. {sentences.join(' ')}
    </span>
  );
}

/** The dots of the lives that took part in an event: colour here is only a second cue, the words say who. */
function Badges({ placed, pigmentOf }: { placed: PlacedMark; pigmentOf: (n: number) => string }) {
  return (
    <span className={styles.badges} aria-hidden="true">
      {placed.sharedWith.map((index) => (
        <span key={index} className={[styles.dot, pigmentOf((index % PIGMENTS) + 1)].join(' ')} />
      ))}
    </span>
  );
}

/** The parts of a mark that are drawn inside it: the hatched ends and the solid core of a span. */
function MarkParts({ band, shape }: { band: Band; shape: MarkShape }) {
  return (
    <>
      {band.hatches.map((hatch) => (
        <span
          key={hatch.y0}
          className={styles.hatch}
          aria-hidden="true"
          style={{ top: px(hatch.y0 - band.y0), height: px(hatch.y1 - hatch.y0) }}
        />
      ))}
      {shape === 'uncertain-span' && band.core !== null ? (
        <span
          className={styles.core}
          aria-hidden="true"
          style={{ top: px(band.core.y0 - band.y0), height: px(band.core.y1 - band.core.y0) }}
        />
      ) : null}
    </>
  );
}

function Mark({
  placed,
  lives,
  lane,
  pigment,
  pigmentOf,
  width,
  merged,
  href,
  current,
  crossing,
  tagged,
  position,
  total,
  onFocus,
  onActivate,
}: {
  placed: PlacedMark;
  lives: readonly WeaveLifeView[];
  lane: LaneLayout;
  pigment: string;
  pigmentOf: (n: number) => string;
  width: number;
  merged: boolean;
  href: string;
  current: boolean;
  crossing: Crossing | null;
  /** The event has a passage tied to it, so the mark carries the passage marker. */
  tagged: boolean;
  /** Where the mark is among all the marks of the weave, for a reader of the few that are drawn. */
  position: number;
  total: number;
  onFocus: (key: MarkKey | null) => void;
  onActivate: (event: MouseEvent<HTMLElement>, key: MarkKey) => void;
}) {
  const life = lives[placed.laneIndex];
  const { shape } = placed.mark;
  if (life === undefined || !(shape in SHAPE_CLASS)) {
    return null;
  }
  const key: MarkKey = { eventId: placed.eventId, laneIndex: placed.laneIndex };
  const open = [placed.openTop ? styles.openTop : '', placed.openBottom ? styles.openBottom : ''];
  return (
    <li
      className={[
        styles.mark,
        SHAPE_CLASS[shape as keyof typeof SHAPE_CLASS],
        placed.wide ? styles.bracket : '',
        placed.sharedWith.length > 1 ? styles.shared : '',
        current ? styles.current : '',
        crossing === 'definitely' ? styles.onLine : '',
        crossing === 'possibly' ? styles.maybeOnLine : '',
        ...open,
        merged ? styles.neutral : pigment,
      ].join(' ')}
      style={{
        top: px(placed.y0),
        height: px(placed.y1 - placed.y0),
        left: `${String(Math.round((placed.x / width) * 100000) / 1000)}%`,
      }}
      data-lane={lane.index}
      aria-posinset={position}
      aria-setsize={total}
    >
      <a
        href={href}
        className={styles.hit}
        onMouseEnter={() => {
          onFocus(key);
        }}
        onMouseLeave={() => {
          onFocus(null);
        }}
        onFocus={() => {
          onFocus(key);
        }}
        onBlur={() => {
          onFocus(null);
        }}
        onClick={(event) => {
          onActivate(event, key);
        }}
      >
        <MarkWords
          placed={placed}
          lives={lives}
          life={life}
          merged={merged}
          current={current}
          crossing={crossing}
          tagged={tagged}
        />
      </a>
      {placed.wide ? null : <MarkParts band={placed} shape={shape} />}
      {tagged ? <PassageMarker /> : null}
      {placed.mark.pending.length > 0 ? (
        <span className={styles.pendingBadge} aria-hidden="true">
          {text.badge.pending}
        </span>
      ) : null}
      {merged ? <Badges placed={placed} pigmentOf={pigmentOf} /> : null}
    </li>
  );
}

/** A small open book above a mark whose event has passages tied to it (the words say so too). */
function PassageMarker() {
  return (
    <svg className={styles.passageMark} viewBox="0 0 10 8" aria-hidden="true">
      <path d="M1 1.5C3 .8 4.3 1 5 1.8 5.7 1 7 .8 9 1.5V7C7 6.3 5.7 6.5 5 7.2 4.3 6.5 3 6.3 1 7Z" />
    </svg>
  );
}

function Threads({ layout, pigmentOf }: { layout: WeaveLayout; pigmentOf: (n: number) => string }) {
  const { width, height } = layout;
  return (
    <svg
      className={styles.threads}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        {layout.lanes.flatMap((lane) => {
          const { thread } = lane;
          if (thread === null) {
            return [];
          }
          const rect = (range: { y0: number; y1: number }) => (
            <rect
              key={range.y0}
              x="0"
              y={range.y0}
              width={width}
              height={Math.max(range.y1 - range.y0, 0)}
            />
          );
          return [
            <clipPath key={`s${String(lane.index)}`} id={`weave-solid-${String(lane.index)}`}>
              {thread.core === null ? null : rect(thread.core)}
            </clipPath>,
            <clipPath key={`d${String(lane.index)}`} id={`weave-dashed-${String(lane.index)}`}>
              {thread.hatches.map(rect)}
            </clipPath>,
          ];
        })}
      </defs>
      {layout.lanes.map((lane) =>
        lane.thread === null ? null : (
          <g key={lane.entityId} className={pigmentOf(lane.pigment)}>
            <path
              d={lane.thread.path}
              className={styles.dashed}
              clipPath={`url(#weave-dashed-${String(lane.index)})`}
            />
            <path
              d={lane.thread.path}
              className={styles.solid}
              clipPath={`url(#weave-solid-${String(lane.index)})`}
            />
          </g>
        ),
      )}
    </svg>
  );
}

const pigmentClass = (laneIndex: number) => styles[`p${String((laneIndex % PIGMENTS) + 1)}`] ?? '';

/**
 * The preview of a mark (W3): its title, its date in both calendars, and what each life did,
 * beside the mark on the side with room. The marks carry the same words for a screen reader, so
 * this is for the eye and hidden from assistive technology.
 */
function Preview({
  layout,
  lives,
  anchor,
}: {
  layout: WeaveLayout;
  lives: readonly WeaveLifeView[];
  anchor: PlacedMark;
}) {
  const across = Math.round((anchor.x / layout.width) * 100000) / 1000;
  const side =
    across > 58
      ? { right: `calc(${String(Math.round((100 - across) * 1000) / 1000)}% + 20px)` }
      : { left: `calc(${String(across)}% + 20px)` };
  return (
    <div
      className={styles.preview}
      aria-hidden="true"
      style={{ top: px(Math.max(anchor.y0 - 12, 0)), ...side }}
    >
      <span className={styles.previewTitle}>{anchor.title}</span>
      <span className={styles.previewDate}>
        <DateLabel {...anchor.words} />
      </span>
      {anchor.parts.map(({ laneIndex, role, headline }) => {
        const life = lives[laneIndex];
        return life === undefined ? null : (
          <span key={laneIndex} className={styles.previewPart}>
            <span className={[styles.dot, pigmentClass(laneIndex)].join(' ')} />
            <b>
              <Name life={life} />
            </b>
            {role === '' ? null : <span>{role}</span>}
            {headline === null ? null : <span className={styles.previewHeadline}>{headline}</span>}
          </span>
        );
      })}
      <span className={styles.previewHint}>{text.preview.read}</span>
    </div>
  );
}

/** What a mark of a band says in words, in both calendars, for a reader who cannot see it. */
function BandMarkWords({ mark, band }: { mark: BandMark; band: BandLayout['band'] }) {
  const sentences = [
    fillTemplate(text.bands.placed[band], { event: mark.eventTitle }),
    ...noteWords(mark.mark),
    ...(mark.openTop ? [text.open.earlier] : []),
    ...(mark.openBottom ? [text.open.later] : []),
  ];
  return (
    <span className="visually-hidden">
      <IsolatedText>{mark.reference}</IsolatedText>. <DateLabel {...mark.words} />.{' '}
      {sentences.join(' ')}
    </span>
  );
}

/**
 * A passage at an event it was revealed or said during (M56): the event's own mark in the
 * column of the band, and a link to the passage's page. Colour is never the only cue: the words
 * say where it is placed and how sure that is.
 */
function BandMarkItem({
  mark,
  band,
  release,
  width,
}: {
  mark: BandMark;
  band: BandLayout['band'];
  release: number;
  width: number;
}) {
  const { shape } = mark.mark;
  return (
    <li
      className={[
        styles.mark,
        styles.bandMark,
        shape in SHAPE_CLASS
          ? SHAPE_CLASS[shape as keyof typeof SHAPE_CLASS]
          : styles.uncertainSpan,
        mark.openTop ? styles.openTop : '',
        mark.openBottom ? styles.openBottom : '',
      ].join(' ')}
      style={{
        top: px(mark.y0),
        height: px(mark.y1 - mark.y0),
        left: `${String(Math.round((mark.x / width) * 100000) / 1000)}%`,
      }}
    >
      <Link href={hrefs.passage(release, mark.passageId)} className={styles.hit}>
        <BandMarkWords mark={mark} band={band} />
      </Link>
      <MarkParts band={mark} shape={shape} />
    </li>
  );
}

/**
 * The passages placed in an era and no event (M56): a faint span across the era's window, with
 * the passages listed under its button. It is the era's own window, hatched where the era's ends
 * are not certain, and it is never a point.
 */
function BandSpanItem({
  span,
  release,
  width,
}: {
  span: BandSpan;
  release: number;
  width: number;
}) {
  const across = (x: number) => `${String(Math.round((x / width) * 100000) / 1000)}%`;
  return (
    <div
      className={styles.bandSpan}
      style={{
        top: px(span.y0),
        height: px(span.y1 - span.y0),
        left: `calc(${across(span.x - LANE_UNITS / 2)} + 8px)`,
        width: `calc(${across(LANE_UNITS)} - 16px)`,
      }}
    >
      {span.hatches.map((hatch) => (
        <span
          key={hatch.y0}
          className={styles.hatch}
          aria-hidden="true"
          style={{ top: px(hatch.y0 - span.y0), height: px(hatch.y1 - hatch.y0) }}
        />
      ))}
      <details className={styles.bandEra}>
        <summary aria-label={fillTemplate(text.bands.era.label, { era: span.name })}>
          {fillTemplate(plural(span.passages.length, text.bands.era.text), {
            era: span.name,
          })}
          <span className="visually-hidden">
            {' '}
            <DateLabel {...span.words} />
          </span>
        </summary>
        <ul>
          {span.passages.map((passage) => (
            <li key={passage.id}>
              <Link href={hrefs.passage(release, passage.id)}>
                <IsolatedText>{passage.reference}</IsolatedText>
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export interface WeaveCanvasProps {
  /** The release the weave is of: a lane's "N undated" chip opens that life's undated events. */
  readonly release: number;
  readonly layout: WeaveLayout;
  readonly lives: readonly WeaveLifeView[];
  /** Where reading the life of a mark at its event is (a bead is a link to it). */
  readonly hrefOf: (key: MarkKey) => string;
  /** The mark under the pointer or keyboard focus, which gets the preview. */
  readonly focus: MarkKey | null;
  /** The event the weave was opened at, which is marked as where the reader was. */
  readonly currentEventId: string | null;
  /** The events with a passage tied to them, by any relation: their marks carry the passage marker. */
  readonly passageEvents: ReadonlySet<string>;
  /** The events on the reading line, which light up, and how they cross it. */
  readonly crossing: ReadonlyMap<string, Crossing>;
  /** The year the reading line is on, for its label. */
  readonly lineYear: DateWords | null;
  /** The drawing of the weave and the reading line over it, for the weave to measure where the line is. */
  readonly planeRef: Ref<HTMLDivElement>;
  readonly lineRef: Ref<HTMLDivElement>;
  readonly onFocus: (key: MarkKey | null) => void;
  readonly onActivate: (event: MouseEvent<HTMLElement>, key: MarkKey) => void;
  readonly scrollerRef: Ref<HTMLDivElement>;
  readonly onScroll: (event: UIEvent<HTMLDivElement>) => void;
  /** What is scrolled into sight; only it and a screen each side are drawn. `null`: not measured yet. */
  readonly view: View | null;
  /** The events whose marks are drawn wherever they are: the open one, the cursor, the focused. */
  readonly keep: ReadonlySet<string>;
  /** A group of events was asked for: the weave zooms in on its period. */
  readonly onGroup: (group: Group) => void;
  /** Where writing a new event for a life is, for the signed-in author; `null` for everyone else. */
  readonly newEventHref: ((lifeId: string) => string) | null;
  /** The stretch of the canvas the "Spread them out" pill is over; no label or name is drawn under it. */
  readonly underCrowd: Range | null;
}

/**
 * The weave canvas (W3, M5): one thread per life down a shared calendar, every event as the
 * mark its timing earns (a link to read it), gilt stitches where lives shared a moment, period
 * washes behind the lanes, and a legend for the marks in use. The page is the same on web and
 * mobile; CSS sets the lane width. Dates are in words in the page for every mark, in both
 * calendars, and the reader's display settings choose which shows. The canvas scrolls in its own
 * frame, so wheel, trackpad, keys, scrollbar, and thumb all move time.
 */
export function WeaveCanvas({
  release,
  layout,
  lives,
  hrefOf,
  focus,
  currentEventId,
  passageEvents,
  crossing,
  lineYear,
  planeRef,
  lineRef,
  onFocus,
  onActivate,
  scrollerRef,
  onScroll,
  view,
  keep,
  onGroup,
  newEventHref,
  underCrowd,
}: WeaveCanvasProps) {
  const pigmentOf = (n: number) => styles[`p${String(n)}`] ?? '';
  const { width, height, merged } = layout;
  const percent = (x: number) => `${String(Math.round((x / width) * 100000) / 1000)}%`;
  const seen = visibleSlice(layout, view, keep);
  // What the pill covers is left out of the drawing, so it never sits over a label or a name.
  const slice = {
    ...seen,
    labels: clearOf(seen.labels, labelBox, underCrowd),
    washes: seen.washes.map((wash) =>
      wash.name === null || clearOf([wash.name], (name) => name, underCrowd).length > 0
        ? wash
        : { ...wash, name: null },
    ),
    bands: seen.bands.map((band) => ({
      ...band,
      labels: clearOf(band.labels, labelBox, underCrowd),
    })),
  };
  const order = focusOrder(layout.marks);
  const positionOf = new Map(
    order.map((mark, index) => [`${mark.eventId}-${String(mark.laneIndex)}`, index + 1]),
  );
  const hasMarks = layout.marks.length > 0 || layout.lanes.some((lane) => lane.thread !== null);
  const anchor =
    focus === null
      ? undefined
      : (layout.marks.find(
          (mark) => mark.eventId === focus.eventId && mark.laneIndex === focus.laneIndex,
        ) ?? layout.marks.find((mark) => mark.eventId === focus.eventId));

  return (
    <div className={styles.weave}>
      <div className={styles.frame}>
        <div
          className={styles.scroller}
          ref={scrollerRef}
          onScroll={onScroll}
          // A scrolling region needs the keyboard to scroll it (WCAG 2.1.1); it has no other way in.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- region is a landmark that scrolls
          tabIndex={0}
          role="region"
          aria-label={text.scroller}
        >
          <div className={styles.canvas} style={vars({ '--lanes': width / LANE_UNITS })}>
            <ul
              className={[styles.heads, merged ? styles.headsMerged : ''].join(' ')}
              aria-label={text.livesLabel}
            >
              <li aria-hidden="true" className={styles.headGutter} />
              {lives.map((life, index) => (
                <li
                  key={life.id}
                  className={[styles.head, pigmentOf((index % PIGMENTS) + 1)].join(' ')}
                >
                  <span className={styles.headName}>
                    <span className={styles.swatch} aria-hidden="true" />
                    <a
                      className={styles.headLink}
                      href={life.readHref}
                      aria-label={fillTemplate(text.lane.read, { name: life.name })}
                    >
                      <Name life={life} />
                    </a>
                    {life.removeHref === null ? null : (
                      <a
                        className={styles.remove}
                        href={life.removeHref}
                        aria-label={fillTemplate(text.lane.removeLabel, { name: life.name })}
                      >
                        {text.lane.removeMark}
                      </a>
                    )}
                  </span>
                  {life.lifespan === null ? (
                    <span className={styles.headNote}>
                      {layout.lanes[index]?.fromEvents === true
                        ? text.birthDeathUnknown
                        : text.noDates}
                    </span>
                  ) : (
                    <span className={styles.headNote}>
                      <DateLabel {...life.lifespan} />
                    </span>
                  )}
                  {life.undated === 0 ? null : (
                    <Link
                      href={hrefs.undated(release, life.id)}
                      className={styles.undated}
                      aria-label={plural(life.undated, {
                        one: text.undatedLabel.replace('{count} events', '{count} event'),
                        other: text.undatedLabel,
                      })}
                    >
                      {fillTemplate(text.undated, { count: life.undated })}
                    </Link>
                  )}
                  {newEventHref === null ? null : (
                    <a
                      className={styles.newEvent}
                      href={newEventHref(life.id)}
                      aria-label={fillTemplate(text.lane.newEventLabel, { name: life.name })}
                    >
                      {text.lane.newEvent}
                    </a>
                  )}
                </li>
              ))}
              {layout.bands.map(({ band }) => (
                <li key={band} className={[styles.head, styles.headBand].join(' ')}>
                  <span className={styles.headName}>{text.bands.column[band]}</span>
                </li>
              ))}
            </ul>
            {hasMarks ? (
              <div
                ref={planeRef}
                className={styles.plane}
                style={vars({ '--height': px(height) })}
                role="group"
                aria-label={text.canvasLabel}
              >
                <div className={styles.gutter} aria-hidden="true" />
                {slice.ticks.map((tick) => (
                  <div
                    key={`${tick.calendar}-${tick.value}`}
                    className={[
                      styles.tick,
                      tick.calendar === 'ah' ? styles.tickAh : styles.tickCe,
                    ].join(' ')}
                    style={{ top: px(tick.y), left: 0 }}
                    aria-hidden="true"
                    data-calendar={tick.calendar}
                  >
                    <span className={styles.tickLabel}>{tick.label}</span>
                  </div>
                ))}
                <div className={styles.field}>
                  {slice.washes.map((wash, index) => (
                    <div
                      key={wash.eventId}
                      className={[styles.wash, index % 2 === 1 ? styles.washAlt : ''].join(' ')}
                      style={{ top: px(wash.y0), height: px(wash.y1 - wash.y0) }}
                    >
                      {wash.hatches.map((hatch) => (
                        <span
                          key={hatch.y0}
                          className={styles.hatch}
                          aria-hidden="true"
                          style={{ top: px(hatch.y0 - wash.y0), height: px(hatch.y1 - hatch.y0) }}
                        />
                      ))}
                      {wash.name === null ? null : (
                        <span
                          className={styles.washName}
                          aria-hidden="true"
                          style={vars({ '--column': wash.name.column })}
                        >
                          {wash.title}
                        </span>
                      )}
                      <span className="visually-hidden">
                        {wash.title}. <DateLabel {...wash.words} />.
                        {wash.openTop ? ` ${text.open.earlier}` : ''}
                        {wash.openBottom ? ` ${text.open.later}` : ''}
                      </span>
                    </div>
                  ))}
                  <Threads layout={layout} pigmentOf={pigmentOf} />
                  {layout.lanes.flatMap((lane) =>
                    lane.thread === null
                      ? []
                      : [
                          lane.thread.openTop ? (
                            <span
                              key={`${lane.entityId}-top`}
                              className={[
                                styles.edge,
                                styles.openTop,
                                pigmentOf(lane.pigment),
                              ].join(' ')}
                              style={{ top: px(14), left: percent(xAt(lane.keys, 14)) }}
                              aria-hidden="true"
                            />
                          ) : null,
                          lane.thread.openBottom ? (
                            <span
                              key={`${lane.entityId}-bottom`}
                              className={[
                                styles.edge,
                                styles.openBottom,
                                pigmentOf(lane.pigment),
                              ].join(' ')}
                              style={{
                                top: px(height - 14),
                                left: percent(xAt(lane.keys, height - 14)),
                              }}
                              aria-hidden="true"
                            />
                          ) : null,
                        ],
                  )}
                  {slice.stitches.map((stitch) => {
                    const line = stitch.shape === 'known-day';
                    const middle = (stitch.y0 + stitch.y1) / 2;
                    return (
                      <span
                        key={stitch.eventId}
                        className={[styles.stitch, line ? '' : styles.stitchBand].join(' ')}
                        aria-hidden="true"
                        style={{
                          left: percent(stitch.x0),
                          width: percent(stitch.x1 - stitch.x0),
                          top: px(line ? middle - 1 : stitch.y0),
                          height: line ? '2px' : px(stitch.y1 - stitch.y0),
                        }}
                      />
                    );
                  })}
                  <ul className={styles.marks}>
                    {focusOrder(slice.marks).map((placed) => {
                      const lane = layout.lanes[placed.laneIndex];
                      return lane === undefined ? null : (
                        <Mark
                          key={`${placed.eventId}-${String(placed.laneIndex)}`}
                          placed={placed}
                          lives={lives}
                          lane={lane}
                          pigment={pigmentOf(lane.pigment)}
                          pigmentOf={pigmentOf}
                          width={width}
                          merged={merged}
                          href={hrefOf({ eventId: placed.eventId, laneIndex: placed.laneIndex })}
                          current={placed.eventId === currentEventId}
                          crossing={crossing.get(placed.eventId) ?? null}
                          tagged={passageEvents.has(placed.eventId)}
                          position={
                            positionOf.get(`${placed.eventId}-${String(placed.laneIndex)}`) ?? 0
                          }
                          total={order.length}
                          onFocus={onFocus}
                          onActivate={onActivate}
                        />
                      );
                    })}
                  </ul>
                  {slice.groups.map((group) => (
                    <button
                      key={`${String(group.lane)}-${String(group.y0)}`}
                      type="button"
                      className={[
                        styles.group,
                        merged ? '' : pigmentOf(layout.lanes[group.lane]?.pigment ?? 1),
                      ].join(' ')}
                      style={{
                        top: px(group.y0),
                        height: px(group.y1 - group.y0),
                        left: percent(layout.lanes[group.lane]?.home ?? 0),
                      }}
                      aria-label={fillTemplate(plural(group.count, text.group.label), {
                        from: group.from,
                        to: group.to,
                      })}
                      onClick={() => {
                        onGroup(group);
                      }}
                    >
                      {plural(group.count, text.group.text)}
                    </button>
                  ))}
                  {slice.labels.map((label) => (
                    <div
                      key={label.eventId}
                      className={[
                        styles.label,
                        label.roles.length > 0 ? styles.labelRoles : '',
                        merged ? '' : pigmentOf(layout.lanes[label.laneIndex]?.pigment ?? 1),
                      ].join(' ')}
                      style={{ top: px(label.y), left: percent(label.x) }}
                      aria-hidden="true"
                    >
                      <span className={styles.labelHead}>
                        <span className={styles.labelTitle}>{label.title}</span>
                        {label.approximate.map((wording) => (
                          <span
                            key={`${String(wording.endpoint)}${String(wording.text)}`}
                            className={styles.badge}
                          >
                            {wording.text ?? text.badge.approximate}
                          </span>
                        ))}
                      </span>
                      {label.roles.length === 0 ? null : (
                        <span className={styles.labelParts}>
                          {label.roles
                            .map(({ laneIndex, role }) =>
                              fillTemplate(text.preview.roleOf, {
                                name: lives[laneIndex]?.name ?? '',
                                role,
                              }),
                            )
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                  ))}
                  {slice.bands.map((band) => (
                    <Fragment key={band.band}>
                      <div
                        className={styles.bandColumn}
                        aria-hidden="true"
                        style={{
                          left: percent(band.x - LANE_UNITS / 2),
                          width: percent(LANE_UNITS),
                        }}
                      />
                      {band.spans.map((span) => (
                        <BandSpanItem
                          key={span.eventId}
                          span={span}
                          release={release}
                          width={width}
                        />
                      ))}
                      <ul className={styles.marks} aria-label={text.bands.column[band.band]}>
                        {band.marks.map((mark) => (
                          <BandMarkItem
                            key={mark.key}
                            mark={mark}
                            band={band.band}
                            release={release}
                            width={width}
                          />
                        ))}
                      </ul>
                      {band.groups.map((group) => (
                        <button
                          key={group.y0}
                          type="button"
                          className={[styles.group, styles.bandGroup].join(' ')}
                          style={{
                            top: px(group.y0),
                            height: px(group.y1 - group.y0),
                            left: percent(band.x),
                          }}
                          aria-label={fillTemplate(plural(group.count, text.bands.group.label), {
                            from: group.from,
                            to: group.to,
                          })}
                          onClick={() => {
                            onGroup(group);
                          }}
                        >
                          {plural(group.count, text.bands.group.text)}
                        </button>
                      ))}
                      {band.labels.map((label) => (
                        <div
                          key={label.eventId}
                          className={[styles.label, styles.bandLabel].join(' ')}
                          style={{ top: px(label.y), left: percent(label.x) }}
                          aria-hidden="true"
                        >
                          <span className={styles.labelTitle}>{label.title}</span>
                        </div>
                      ))}
                    </Fragment>
                  ))}
                  {anchor === undefined ? null : (
                    <Preview layout={layout} lives={lives} anchor={anchor} />
                  )}
                </div>
              </div>
            ) : (
              <p className={styles.empty}>{text.empty}</p>
            )}
          </div>
        </div>
        {hasMarks ? (
          // The line is drawn for the eye; the panel and the marks carry its words.
          <div ref={lineRef} className={styles.line} aria-hidden="true">
            {lineYear === null ? null : (
              <span className={styles.linePill}>
                <DateLabel {...lineYear} />
              </span>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * What the canvas leaves out at this zoom, said in words, as a small note floating over the
 * canvas so the full-screen weave never scrolls the page to reach it. The legend of the marks is
 * in the View menu.
 */
export function ZoomNote({
  layout,
  listHref,
}: {
  readonly layout: WeaveLayout;
  /** The same lives as a table, which has every event: where the note of what is left out points. */
  readonly listHref: string;
}) {
  if (layout.hiddenLabels === 0 && layout.groupedEvents === 0) {
    return null;
  }
  return (
    <p className={styles.omitted}>
      <span className={styles.omittedLong}>
        {layout.hiddenLabels === 0 ? '' : `${plural(layout.hiddenLabels, text.omitted.labels)} `}
        {layout.groupedEvents === 0
          ? ''
          : `${plural(layout.groupedEvents, text.omitted.groups)} ${text.omitted.twice} `}
        {text.omitted.zoom}{' '}
      </span>
      <span className={styles.omittedShort}>
        {[
          layout.hiddenLabels === 0 ? null : plural(layout.hiddenLabels, text.omitted.short.labels),
          layout.groupedEvents === 0
            ? null
            : plural(layout.groupedEvents, text.omitted.short.groups),
        ]
          .filter((part) => part !== null)
          .join(' · ')}
        {' · '}
      </span>
      <Link href={listHref}>{text.omitted.list}</Link>
    </p>
  );
}
