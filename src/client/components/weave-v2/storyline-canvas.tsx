'use client';

import Link from 'next/link';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode, UIEvent } from 'react';

import { vars } from '@/client/helpers/css-vars';
import { useElementWidth } from '@/client/helpers/use-element-width';
import { useMediaQuery } from '@/client/helpers/use-media-query';
import { initialOf, plural } from '@/shared/helpers';
import type { ComparisonResponse, WeaveBand, WeavePassages } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';
import { PassageMarker } from '../weave/passage-marker';
import { WINDOW_HEIGHT } from '../weave/scale';
import { nearView } from '../weave/virtual';
import type { View } from '../weave/virtual';
import { PeriodWords } from '../weaves-v2-period';

import { passagesByEvent } from './passage-counts';
import { layoutStoryline } from './storyline';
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
const DOT_RADIUS = 4.5;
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

export interface StorylineCanvasProps {
  readonly comparison: ComparisonResponse;
  /** The lives in lane order. */
  readonly lives: readonly CanvasLife[];
  /** The passages of the release: each row counts the ones at its event. */
  readonly passages: WeavePassages;
  readonly sharedOnly: boolean;
  /** The bands that are on: a row with a passage of one carries M56's marker. */
  readonly bands: readonly WeaveBand[];
  /** The open event: its row is selected. */
  readonly open: string | null;
  /** The event whose row the canvas opens scrolled to; later changes of it are ignored. */
  readonly target: string | null;
  /**
   * The key events, drawn bold and filled. The release marks none (FU-238), so the page passes
   * none and nothing is key until an author flag exists.
   */
  readonly keyEventIds?: ReadonlySet<string>;
  /** The address of a period's own weave, for "See this period". */
  readonly periodHref: (eventId: string) => string;
  readonly onOpen: (eventId: string) => void;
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
  knotRadius,
}: {
  row: StorylineRow;
  selected: boolean;
  pigments: ReadonlyMap<string, number>;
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
            r={DOT_RADIUS}
            className={styles.dot}
            data-mark="dot"
            data-key={row.key ? '' : undefined}
            data-window={row.window ? '' : undefined}
          />
          {ring(DOT_RADIUS, dot.x)}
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
 * than `VIRTUAL_ROWS` rows only those near the view are drawn (`nearView`).
 */
export function StorylineCanvas({
  comparison,
  lives,
  passages,
  sharedOnly,
  bands,
  open,
  target,
  keyEventIds,
  periodHref,
  onOpen,
}: StorylineCanvasProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const phone = useMediaQuery(PHONE_QUERY);
  const width = useElementWidth(scroller, SERVER_WIDTH);
  const [view, setView] = useState<View | null>(null);
  const [focused, setFocused] = useState<string | null>(null);

  const storyline: Storyline = useMemo(
    () =>
      layoutStoryline(
        { comparison, lives },
        {
          phone,
          width,
          sharedOnly,
          ...(open === null ? {} : { openEventId: open }),
          ...(keyEventIds === undefined ? {} : { keyEventIds }),
        },
      ),
    [comparison, lives, phone, width, sharedOnly, open, keyEventIds],
  );
  const counts = useMemo(() => passagesByEvent(passages, bands), [passages, bands]);

  const { rows, columns, unit } = storyline;
  const knotRadius = phone ? KNOT_RADIUS.phone : KNOT_RADIUS.web;
  const stripped = storyline.bands.some((band) => band.narrow);
  const origin = stripped ? MARGIN.strip : MARGIN.web;
  const gutter = origin + Math.max(0, ...columns.map((column) => column.x)) + GUTTER_AFTER;
  const labelled = storyline.bands.length > 0 && !stripped;
  const names = new Map(lives.map((life) => [life.id, life.name]));
  const pigments = new Map(columns.map((column) => [column.entityId, column.pigment]));

  // Opens with the target's row a third of the way down; it moves again only if the row does.
  const targetY = rows.find((row) => row.eventId === target)?.y ?? null;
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
    const at = rows.findIndex((row) => row.eventId === focused);
    const el = scroller.current?.querySelector<HTMLElement>(`[data-row="${String(at)}"]`);
    if (el !== null && el !== undefined && el !== document.activeElement) {
      el.focus();
    }
  }, [focused, rows]);

  const moveFocus = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    const at = Number(event.target instanceof HTMLElement ? event.target.dataset.row : NaN);
    const next = rows[at + step];
    if (step === 0 || !Number.isInteger(at) || next === undefined) {
      return;
    }
    event.preventDefault();
    setFocused(next.eventId);
  };

  const rowContent = (row: StorylineRow): ReactNode => {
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
              {phone && row.between ? `${text.between} ` : ''}
              <DateLabel {...row.years} />
            </>
          )}
          {row.rangeMark === null ? null : (
            <span className={styles.range} style={{ width: row.rangeMark }} aria-hidden="true" />
          )}
        </span>
      </>
    );
  };

  return (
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
          }),
          height: storyline.height,
        }}
      >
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
            {drawn.map(({ row }) => (
              <Marks
                key={row.eventId}
                row={row}
                selected={row.eventId === open}
                pigments={pigments}
                knotRadius={knotRadius}
              />
            ))}
          </g>
        </svg>
        {storyline.gaps.map((gap) => (
          <p key={gap.afterRow} className={styles.gap} style={{ top: gap.y }}>
            {plural(gap.years, text.gap)}
          </p>
        ))}
        <ol className={styles.rows} aria-label={text.rows}>
          {drawn.map(({ row, at }) => (
            <li
              key={row.eventId}
              className={styles.item}
              style={{ top: row.y }}
              aria-posinset={at + 1}
              aria-setsize={rows.length}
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
                {rowContent(row)}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
