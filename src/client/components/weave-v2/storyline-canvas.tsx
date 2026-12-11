'use client';

import Link from 'next/link';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, UIEvent } from 'react';

import { vars } from '@/client/helpers/css-vars';
import { useElementWidth } from '@/client/helpers/use-element-width';
import { useMediaQuery } from '@/client/helpers/use-media-query';
import type { DateWords } from '@/shared/calendar';
import { fillTemplate, initialOf, plural } from '@/shared/helpers';
import type { ComparisonResponse, NumrangeBounds, WeaveBand, WeavePassages } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { PassageMarker } from '../weave/passage-marker';
import { WINDOW_HEIGHT } from '../weave/scale';
import { nearView } from '../weave/virtual';
import type { View } from '../weave/virtual';
import { PeriodWords } from '../weaves-v2-period';

import { EventPane, EventTray } from './event-pane';
import { PaneBar } from './pane-bar';
import { CANVAS_MIN } from './pane-width';
import { passagesByEvent } from './passage-counts';
import { NARROW_WIDTH, layoutStoryline } from './storyline';
import type { Point, PeriodBand, Storyline, StorylineColumn, StorylineRow } from './storyline';
import styles from './storyline-canvas.module.css';

const text = strings.weavesV2.canvas;

/** The same width as the toolbar's View menu: under it the canvas is a phone's. */
const PHONE_QUERY = '(max-width: 719px)';
/** More rows than this and only the rows near the view are drawn. */
export const VIRTUAL_ROWS = 300;
/** The width the page the server sends is laid out for, until the canvas is measured. */
const SERVER_WIDTH = 1280;

/** What is drawn, in pixels: the design's sizes (the layout only says where). */
const KNOT_RADIUS = { web: 8, phone: 7 };
/** The paper ring round a knot, and the rubric ring round the selected one. */
const KNOT_RING = 2;
const KEY_CENTRE_RADIUS = 3;
const SELECTED_RING_GAP = 3;
/** How far a frayed end runs on past the thread's last row, dashed. */
const FRAY = 18;
/** The space round the threads: before the first column, and after the last. */
const MARGIN = { web: 24, strip: 26 };
const GUTTER_AFTER = 24;
/** The room a period's label takes at the right of the rows on the web. */
const LABEL_WIDTH = 260;

interface CanvasLife {
  readonly id: string;
  readonly name: string;
  readonly isOngoing: boolean;
}

/** A period next to the one in view, and the address of its weave. */
export interface CanvasPeriodLink {
  readonly name: string;
  readonly href: string;
}

/**
 * The period the canvas is of (design 1b, "A period"): its header, and the links to the periods
 * on either side of it, which are `null` at the first and the last.
 */
export interface CanvasPeriod {
  readonly eventId: string;
  readonly name: string;
  readonly years: DateWords | null;
  /** The address of the same lives without the period. */
  readonly showAllHref: string;
  readonly previous: CanvasPeriodLink | null;
  readonly next: CanvasPeriodLink | null;
}

/**
 * A range of years the canvas is of (M93): the period's header with the years as its title, and
 * the rule and "might fall" rows, but no links to other periods and no period bands.
 */
export interface CanvasRange {
  /** "1 AH – 10 AH", "Up to 610 CE" or "From 11 AH", in both calendars. */
  readonly title: DateWords;
  /** The window of the years: certain is inside it, `maybe` only overlaps it. A `null` side is open. */
  readonly extent: NumrangeBounds;
  /** The address of the same lives without the years. */
  readonly showAllHref: string;
}

export interface StorylineCanvasProps {
  /** The release the weave was read in, for the open event's own route and its reading page. */
  readonly release: number;
  readonly comparison: ComparisonResponse;
  /** The lives in lane order. */
  readonly lives: readonly CanvasLife[];
  /** The passages of the release: each row counts the ones at its event. */
  readonly passages: WeavePassages;
  readonly sharedOnly: boolean;
  /** The bands that are on: a row with a passage of one carries M56's marker. */
  readonly bands: readonly WeaveBand[];
  /** The open event: its row is selected, and it shows in the pane (the tray on a phone). */
  readonly open: string | null;
  /** The life the address says to read the open event as (`as=`); the first drawn life in it when none. */
  readonly readAs: string | null;
  /** The event whose row the canvas opens scrolled to; later changes of it are ignored. */
  readonly target: string | null;
  /**
   * The key events, drawn bold and filled. The release marks none (FU-238), so the page passes
   * none and nothing is key until an author flag exists.
   */
  readonly keyEventIds?: ReadonlySet<string>;
  /** The period in view: its header, "Might fall in this period", and the way on. No bands are drawn inside it. */
  readonly period?: CanvasPeriod;
  /** A range of years in view, in place of a period. */
  readonly range?: CanvasRange;
  /** The address of a period's own weave, for "See this period". */
  readonly periodHref: (eventId: string) => string;
  /** A row is chosen, or the pane or tray is closed (`null`). */
  readonly onOpen: (eventId: string | null) => void;
}

/** A smooth path through the thread's points: it leaves and enters each one going straight down. */
function curve(points: readonly Point[]): string {
  return points
    .map((point, at) => {
      const before = points[at - 1];
      if (before === undefined) {
        return `M${String(point.x)} ${String(point.y)}`;
      }
      const middle = (before.y + point.y) / 2;
      return `C${String(before.x)} ${String(middle)} ${String(point.x)} ${String(middle)} ${String(point.x)} ${String(point.y)}`;
    })
    .join('');
}

const pigmentClass = (pigment: number) => styles[`p${String(pigment)}`] ?? '';

/** A life's thread with its initial above it; frayed ends run on, dashed. */
function Thread({
  column,
  initial,
  knotRadius,
}: {
  column: StorylineColumn;
  initial: string;
  knotRadius: number;
}) {
  const { thread } = column;
  const first = thread?.points[0];
  const last = thread?.points.at(-1);
  if (thread === null || first === undefined || last === undefined) {
    return null;
  }
  const top = first.y - (thread.frayedStart ? FRAY : knotRadius);
  return (
    <g className={pigmentClass(column.pigment)}>
      <path d={curve(thread.points)} className={styles.thread} />
      {thread.frayedStart ? (
        <line x1={first.x} y1={top} x2={first.x} y2={first.y} className={styles.fray} />
      ) : null}
      {thread.frayedEnd ? (
        <line x1={last.x} y1={last.y} x2={last.x} y2={last.y + FRAY} className={styles.fray} />
      ) : null}
      <text x={first.x} y={top - 6} textAnchor="middle" className={styles.initial}>
        {initial}
      </text>
    </g>
  );
}

/** What a row puts on its column: a dot for each life that took part, or one gilt knot for several. */
function Marks({
  row,
  selected,
  pigments,
  dotRadius,
  knotRadius,
}: {
  row: StorylineRow;
  selected: boolean;
  pigments: ReadonlyMap<string, number>;
  dotRadius: number;
  knotRadius: number;
}) {
  const ring = (radius: number, x: number) =>
    selected ? (
      <circle cx={x} cy={row.y} r={radius + SELECTED_RING_GAP} className={styles.ring} />
    ) : null;
  return (
    <>
      {row.dots.map((dot) => (
        <g key={dot.entityId} className={pigmentClass(pigments.get(dot.entityId) ?? 1)}>
          <circle
            cx={dot.x}
            cy={row.y}
            r={dotRadius}
            className={styles.dot}
            data-mark="dot"
            data-key={row.key ? '' : undefined}
            data-window={row.window ? '' : undefined}
          />
          {ring(dotRadius, dot.x)}
        </g>
      ))}
      {row.knot === null ? null : (
        <g>
          <circle
            cx={row.knot.x}
            cy={row.y}
            r={knotRadius}
            className={styles.knot}
            strokeWidth={KNOT_RING}
            data-mark="knot"
          />
          {row.key ? (
            <circle
              cx={row.knot.x}
              cy={row.y}
              r={KEY_CENTRE_RADIUS}
              className={styles.knotCentre}
            />
          ) : null}
          {ring(knotRadius, row.knot.x)}
        </g>
      )}
    </>
  );
}

/** A period at the right of the rows: the name, its years and events, and the way into it. */
function BandLabel({ band, href }: { band: PeriodBand; href: string }) {
  return (
    <div className={styles.bandLabel}>
      <span className={styles.bandName}>{band.name}</span>
      <span className={styles.bandWhen}>
        <PeriodWords period={{ years: band.years, events: band.eventCount }} />
      </span>
      <Link href={href} className={styles.bandLink}>
        {text.seePeriod}
      </Link>
    </div>
  );
}

/** The part of the canvas that is in view, as the scroller says. */
const viewOf = (el: HTMLElement): View => ({
  top: el.scrollTop,
  bottom: el.scrollTop + el.clientHeight,
});

/** Where to scroll to put a row a third of the way down the window. */
const scrollTopFor = (y: number, height: number) => Math.max(0, y - height / 3);

/**
 * The weave v2 storyline (M86, design 1b): one vertical canvas that scrolls under the toolbar,
 * the same on the web and on a phone. Where everything goes is `layoutStoryline`'s; this draws
 * it: the threads, dots and knots in one SVG, hidden from a screen reader, and a row button for
 * each event, in time order, with its date, its title in full and its passages, which are what a
 * screen reader reads. Behind them are the period washes and the selected row's wash. With more
 * than `VIRTUAL_ROWS` rows only those near the view are drawn (`nearView`). The open event shows
 * beside it (M88): a resizable pane on the web, drawn after the canvas as its sibling in the row
 * the page puts them in, or the shared tray on a phone; both step through the rows in order.
 */
export function StorylineCanvas({
  release,
  comparison,
  lives,
  passages,
  sharedOnly,
  bands,
  open,
  readAs,
  target,
  keyEventIds,
  period,
  range,
  periodHref,
  onOpen,
}: StorylineCanvasProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery(PHONE_QUERY);
  const width = useElementWidth(scroller, SERVER_WIDTH);
  const [view, setView] = useState<View | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  // How wide the reader has dragged the pane while the page is open; `null` is its starting width.
  const [paneWidth, setPaneWidth] = useState<number | null>(null);
  const pane = useRef<HTMLElement>(null);

  const periodId = period?.eventId;
  const rangeExtent = range?.extent;
  const storyline: Storyline = useMemo(
    () =>
      layoutStoryline(
        { comparison, lives },
        {
          phone,
          // Only whether the canvas is narrower than a period's strip matters to the layout, so
          // dragging the pane does not lay every row out again.
          width: Math.min(width, NARROW_WIDTH),
          sharedOnly,
          ...(periodId === undefined ? {} : { period: periodId }),
          ...(rangeExtent === undefined ? {} : { range: rangeExtent }),
          ...(open === null ? {} : { openEventId: open }),
          ...(keyEventIds === undefined ? {} : { keyEventIds }),
        },
      ),
    [comparison, lives, phone, width, sharedOnly, periodId, rangeExtent, open, keyEventIds],
  );
  const counts = useMemo(() => passagesByEvent(passages, bands), [passages, bands]);

  const { rows, maybe, columns, unit } = storyline;
  // The header band of a period, or of a range of years: its title, what is under it, and the way back to all.
  const head =
    period !== undefined
      ? {
          title: period.name,
          when: <PeriodWords period={{ years: period.years, events: rows.length }} />,
          showAllHref: period.showAllHref,
        }
      : range !== undefined
        ? {
            title: <DateLabel {...range.title} />,
            when: plural(rows.length, strings.weavesV2.periodEvents),
            showAllHref: range.showAllHref,
          }
        : null;
  // The keyboard moves down the woven rows and on into the ones that might fall in the period.
  const everyRow = useMemo(() => [...rows, ...maybe], [rows, maybe]);
  const knotRadius = phone ? KNOT_RADIUS.phone : KNOT_RADIUS.web;
  const stripped = storyline.bands.some((band) => band.narrow);
  const origin = stripped ? MARGIN.strip : MARGIN.web;
  const gutter = origin + Math.max(0, ...columns.map((column) => column.x)) + GUTTER_AFTER;
  const labelled = storyline.bands.length > 0 && !stripped;
  const names = new Map(lives.map((life) => [life.id, life.name]));
  const pigments = new Map(columns.map((column) => [column.entityId, column.pigment]));

  // Opens with the target's row a third of the way down; it moves again only if the row does.
  const targetY = everyRow.find((row) => row.eventId === target)?.y ?? null;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el !== null && targetY !== null) {
      el.scrollTop = scrollTopFor(targetY, el.clientHeight);
    }
  }, [targetY]);

  // The canvas takes the height the page leaves under the toolbar: the window less what is above it.
  useLayoutEffect(() => {
    const fit = () => {
      const el = scroller.current;
      el?.style.setProperty(
        '--above',
        `${String(el.getBoundingClientRect().top + window.scrollY)}px`,
      );
    };
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
    };
  }, []);

  const virtual = rows.length > VIRTUAL_ROWS;
  const seen = virtual
    ? (view ?? {
        top: scrollTopFor(targetY ?? 0, WINDOW_HEIGHT),
        bottom: scrollTopFor(targetY ?? 0, WINDOW_HEIGHT) + WINDOW_HEIGHT,
      })
    : null;
  const near = nearView(seen);
  const inView = (y: number) => near({ y0: y - unit / 2, y1: y + unit / 2 });
  // The open row and the one in focus are always drawn, so the keyboard never loses its element.
  const drawn = rows.flatMap((row, at) =>
    inView(row.y) || row.eventId === open || row.eventId === focused ? [{ row, at }] : [],
  );

  // An arrow key to a row that is not drawn asks for it by setting `focused`, which draws it; the
  // browser scrolls to it when it takes the focus here.
  useLayoutEffect(() => {
    const at = everyRow.findIndex((row) => row.eventId === focused);
    const el = scroller.current?.querySelector<HTMLElement>(`[data-row="${String(at)}"]`);
    if (el !== null && el !== undefined && el !== document.activeElement) {
      el.focus();
    }
  }, [focused, everyRow]);

  const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const at = Number(event.target instanceof HTMLElement ? event.target.dataset.row : NaN);
    const next = everyRow[at + step];
    if (step === 0 || !Number.isInteger(at) || next === undefined) {
      return;
    }
    event.preventDefault();
    setFocused(next.eventId);
  };

  // The open event: stepping goes through the rows in order, the might-fall rows after the woven ones.
  const openAt = everyRow.findIndex((row) => row.eventId === open);
  const openRow = everyRow[openAt];
  const step = (direction: 1 | -1) => {
    const next = everyRow[openAt + direction];
    const el = scroller.current;
    if (next === undefined) {
      return;
    }
    onOpen(next.eventId);
    if (el !== null) {
      el.scrollTop = scrollTopFor(next.y, el.clientHeight);
    }
  };
  // Closing hands focus back to the row that was open.
  const close = () => {
    scroller.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    onOpen(null);
  };
  const detail =
    openRow === undefined
      ? null
      : {
          release,
          row: openRow,
          readAs,
          passages: counts.get(openRow.eventId)?.count ?? 0,
          canStep: { earlier: openAt > 0, later: openAt < everyRow.length - 1 },
        };

  const rowContent = (row: StorylineRow, mightFall: boolean): ReactNode => {
    const passage = counts.get(row.eventId);
    return (
      <>
        <span className={styles.text}>
          <span className={styles.title}>{row.title}</span>
          {passage === undefined ? null : (
            <span className={styles.passages}>
              {passage.banded ? <PassageMarker className={styles.marker} /> : null}
              {plural(passage.count, text.passages)}
            </span>
          )}
        </span>
        <span className={styles.when}>
          {row.years === null ? null : (
            <>
              {(phone || mightFall) && row.between ? `${text.between} ` : ''}
              <DateLabel {...row.years} />
            </>
          )}
        </span>
      </>
    );
  };

  /** A row's button, in a list of `size` rows, as the `position`th (from 1); `at` is its place for the arrow keys. */
  const rowItem = (row: StorylineRow, at: number, position: number, size: number) => (
    <li
      key={row.eventId}
      className={styles.item}
      style={{ top: row.y }}
      aria-posinset={position}
      aria-setsize={size}
    >
      <button
        type="button"
        className={[styles.row, row.key ? styles.key : ''].join(' ')}
        data-row={at}
        aria-current={row.eventId === open ? 'true' : undefined}
        onClick={() => {
          onOpen(row.eventId);
        }}
        onKeyDown={moveFocus}
        onFocus={() => {
          setFocused(row.eventId);
        }}
        onBlur={() => {
          setFocused(null);
        }}
      >
        {rowContent(row, at >= rows.length)}
      </button>
    </li>
  );

  const marksOf = (row: StorylineRow) => (
    <Marks
      key={row.eventId}
      row={row}
      selected={row.eventId === open}
      pigments={pigments}
      dotRadius={storyline.dotRadius}
      knotRadius={knotRadius}
    />
  );

  return (
    <>
      <div
        ref={scroller}
        className={styles.scroller}
        onScroll={
          virtual
            ? (event: UIEvent<HTMLDivElement>) => {
                setView(viewOf(event.currentTarget));
              }
            : undefined
        }
      >
        <div
          className={styles.plane}
          style={{
            ...vars({
              '--row': `${String(unit)}px`,
              '--gutter': `${String(gutter)}px`,
              '--inset': `${String(labelled ? LABEL_WIDTH : 0)}px`,
              // Beside the pane the canvas narrows to this and then scrolls sideways.
              '--floor': `${String(detail === null || phone ? 0 : CANVAS_MIN)}px`,
              ...(storyline.head === null ? {} : { '--head': `${String(storyline.head)}px` }),
            }),
            height: storyline.height,
          }}
        >
          {head === null || storyline.head === null ? null : (
            <header className={styles.head}>
              <div className={styles.headText}>
                <h2 className={styles.periodName}>{head.title}</h2>
                <p className={styles.periodWhen}>
                  {head.when}
                  {maybe.length === 0
                    ? null
                    : ` · ${fillTemplate(text.mightFallHere, { count: maybe.length })}`}
                </p>
              </div>
              <Link href={head.showAllHref} className={styles.showAll}>
                {text.showAll}
              </Link>
            </header>
          )}
          {storyline.bands.flatMap((band, at) =>
            near({ y0: band.y0, y1: band.y1 })
              ? [
                  band.narrow ? (
                    <Link
                      key={band.eventId}
                      href={periodHref(band.eventId)}
                      className={styles.strip}
                      data-tone={at % 2}
                      style={{ top: band.y0, height: band.y1 - band.y0 }}
                    >
                      {band.name} · <DateLabel {...band.years} />
                    </Link>
                  ) : (
                    <div
                      key={band.eventId}
                      className={styles.band}
                      data-tone={at % 2}
                      style={{ top: band.y0, height: band.y1 - band.y0 }}
                    >
                      <BandLabel band={band} href={periodHref(band.eventId)} />
                    </div>
                  ),
                ]
              : [],
          )}
          {storyline.selected === null ? null : (
            <div className={styles.selected} style={{ top: storyline.selected.y - unit / 2 }} />
          )}
          <svg
            className={styles.drawing}
            width={gutter}
            height={storyline.height}
            style={vars({ '--thread': storyline.threadWidth })}
            aria-hidden="true"
            focusable="false"
          >
            <g transform={`translate(${String(origin)} 0)`}>
              {columns.map((column) => (
                <Thread
                  key={column.entityId}
                  column={column}
                  initial={initialOf(names.get(column.entityId) ?? '')}
                  knotRadius={knotRadius}
                />
              ))}
              {drawn.map(({ row }) => marksOf(row))}
              {maybe.map(marksOf)}
            </g>
          </svg>
          {storyline.gaps.map((gap) => (
            <p key={gap.afterRow} className={styles.gap} style={{ top: gap.y }}>
              {plural(gap.years, text.gap)}
            </p>
          ))}
          <ol className={styles.rows} aria-label={text.rows}>
            {drawn.map(({ row, at }) => rowItem(row, at, at + 1, rows.length))}
          </ol>
          {storyline.maybeRule === null ? null : (
            <h3 className={styles.mightFall} style={{ top: storyline.maybeRule }}>
              <span>
                {fillTemplate(range === undefined ? text.mightFall : text.mightFallInYears, {
                  count: maybe.length,
                })}
              </span>
            </h3>
          )}
          {maybe.length === 0 ? null : (
            <ol
              className={styles.rows}
              aria-label={range === undefined ? text.mightFallRows : text.mightFallInYearsRows}
            >
              {maybe.map((row, at) => rowItem(row, rows.length + at, at + 1, maybe.length))}
            </ol>
          )}
        </div>
        {period === undefined || (period.previous === null && period.next === null) ? null : (
          <nav className={styles.periods} aria-label={text.otherPeriods}>
            {period.previous === null ? null : (
              <Link href={period.previous.href} className={styles.previous}>
                {fillTemplate(text.previousPeriod, { name: period.previous.name })}
              </Link>
            )}
            {period.next === null ? null : (
              <Link href={period.next.href} className={styles.next}>
                {fillTemplate(text.nextPeriod, { name: period.next.name })}
              </Link>
            )}
          </nav>
        )}
      </div>
      {detail === null ? null : phone ? (
        <EventTray {...detail} onStep={step} onClose={close} />
      ) : (
        <>
          <PaneBar paneRef={pane} width={paneWidth} onWidth={setPaneWidth} />
          <EventPane {...detail} onStep={step} onClose={close} paneRef={pane} width={paneWidth} />
        </>
      )}
    </>
  );
}
