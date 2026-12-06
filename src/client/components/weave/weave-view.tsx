'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, UIEvent } from 'react';

import { useIsAuthor } from '@/client/api/use-is-author';
import { newEventWithRoute } from '@/client/author/author-routes';
import { useDebounced } from '@/client/helpers/use-debounced';
import { useMediaQuery } from '@/client/helpers/use-media-query';
import { currentSettings } from '@/client/reader/current-settings';
import { fillTemplate, plural } from '@/shared/helpers';
import {
  EVERYONE,
  WEAVE_BANDS,
  ZOOM_MAX,
  crossSectionAtSchema,
  crossSectionAtText,
  displayOverridesOf,
  hrefs,
} from '@/shared/model';
import type { ComparisonResponse, ComparisonState, WeaveBand, WeavePassages } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';

import { momentWindow, passagesInWindow } from './bands';
import { findCrowd } from './crowd';
import { focusOrder, eventMarks, neighbourMark } from './focus-order';
import { parseJump } from './jump';
import { PIGMENTS, initialZoom, layoutWeave } from './layout';
import type { PlacedMark } from './layout';
import { measureLine } from './line-geometry';
import { addressCursor, lineYear, readingAt } from './reading-cursor';
import type { Moment } from './reading-cursor';
import { eventAtLine, eventsOnLine, nearestEvents, stepTarget } from './reading-line';
import { ReadingPanel } from './reading-panel';
import { firstEra, lifeLines } from './reading-words';
import { WINDOW_HEIGHT, viewSpan } from './scale';
import { useCrossSection } from './use-cross-section';
import { ViewSwitch } from './view-switch';
import { WeaveCanvas } from './weave-canvas';
import type { MarkKey } from './weave-canvas';
import type { WeaveLifeView } from './weave-names';
import { WeavePane } from './weave-pane';
import styles from './weave-view.module.css';

const text = strings.weave;

/** How many zoom levels the − and + buttons move: about 1.6 times closer, as in W3. */
const ZOOM_STEP = 10;
/** The space left above the start of a link's window, so it is not under the lane headers. */
const WINDOW_MARGIN = 96;
/** How long the reading line stays still before the panel reads it (and the address is written). */
const SETTLE_MS = 200;
/** Narrower than this the docked card replaces the preview, a first tap only focuses, and an event opens as a sheet. */
const DOCKED_QUERY = '(max-width: 719px)';

/** A life as the page sends it: its names and dates, before the links that depend on the view. */
type WeaveLifeData = Omit<WeaveLifeView, 'readHref' | 'removeHref'>;

export interface WeaveViewProps {
  readonly release: number;
  readonly comparison: ComparisonResponse;
  readonly lives: readonly WeaveLifeData[];
  /** The lives whose lifespan has no end. */
  readonly ongoing: readonly string[];
  /** The passages of the release and where they are placed, for the marker, the bands and the panel. */
  readonly passages: WeavePassages;
  /** The view the link asked for (plan 9.6). */
  readonly initial: {
    readonly mode: ComparisonState['mode'];
    readonly zoom: number | null;
    readonly sharedOnly: boolean;
    /** The bands of passages that are on. */
    readonly bands: readonly WeaveBand[];
    readonly eventId: string | null;
    /** The date or span the link put the reading line on, when it is not an event. */
    readonly date: Moment | null;
    /** The event open in the pane, and the entity it is read as (an id, or `everyone`). */
    readonly open: string | null;
    readonly as: string;
    readonly from: string | null;
    readonly to: string | null;
  };
}

/** The view as it is now: what is scrolled into sight, and where the reading line is on the canvas. */
const viewOf = (el: HTMLDivElement, plane: HTMLElement | null, line: HTMLElement | null) => ({
  measured: true,
  top: el.scrollTop,
  bottom: el.scrollTop + el.clientHeight,
  line: measureLine(el, plane, line)?.line ?? null,
});

/** A click that means "open it here", not "open it in a new tab or window". */
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

const sameMark = (a: MarkKey | null, b: MarkKey | null) =>
  a !== null && b !== null && a.eventId === b.eventId && a.laneIndex === b.laneIndex;

/**
 * The weave with its controls (W3, M5): scrolling, zoom, the preview of the mark in focus (a
 * card beside it on the web and docked below on a phone), "Spread them out", the shared-only
 * filter, lanes or merged, and weaving another life in. A mark opens its event in a pane beside
 * the weave (a full sheet on a phone), read as the life whose dot it is (W4, M6). The view
 * (lives, mode, zoom, the event in focus, the filter, the open event and who it is read as) is
 * kept in the address, so a link to it opens the same view.
 */
export function WeaveView({
  release,
  comparison,
  lives,
  ongoing,
  passages,
  initial,
}: WeaveViewProps) {
  const [zoom, setZoom] = useState(() => initialZoom(initial, comparison));
  const [mode, setMode] = useState(initial.mode);
  const [sharedOnly, setSharedOnly] = useState(initial.sharedOnly);
  const [bands, setBands] = useState(initial.bands);
  const [cursor, setCursor] = useState(initial.open ?? initial.eventId);
  const [openId, setOpenId] = useState(initial.open);
  const [readAs, setReadAs] = useState(initial.as);
  const [focus, setFocus] = useState<MarkKey | null>(null);
  // A mark the reader picked, and the reading line it was picked at: it is kept until the line moves.
  const [picked, setPicked] = useState<{ key: MarkKey; line: number | null } | null>(null);
  const [moment, setMoment] = useState<Moment | null>(initial.date);
  const [jumpText, setJumpText] = useState('');
  const [jumpNote, setJumpNote] = useState<string | null>(null);
  const [view, setView] = useState<{
    measured: boolean;
    top: number;
    bottom: number;
    line: number | null;
  }>({
    measured: false,
    top: 0,
    bottom: WINDOW_HEIGHT,
    line: null,
  });
  const isAuthor = useIsAuthor();
  const docked = useMediaQuery(DOCKED_QUERY);

  const scroller = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const lineEl = useRef<HTMLDivElement>(null);
  const anchor = useRef<string | null>(null);
  const opened = useRef(false);
  const frame = useRef(0);
  const opener = useRef<HTMLElement | null>(null);

  const ongoingIds = useMemo(() => new Set(ongoing), [ongoing]);
  // The open event and the one the line was put on are drawn on their own, not gathered by period.
  const layout = useMemo(
    () =>
      layoutWeave(comparison, ongoingIds, {
        zoom,
        mode,
        sharedOnly,
        keep: new Set([openId, cursor].filter((eventId) => eventId !== null)),
        bands: { shown: bands, passages },
      }),
    [comparison, ongoingIds, zoom, mode, sharedOnly, openId, cursor, bands, passages],
  );
  const passageEvents = useMemo(() => new Set(passages.taggedEventIds), [passages]);
  const order = useMemo(() => focusOrder(layout.marks), [layout.marks]);
  const ids = useMemo(() => lives.map((life) => life.id), [lives]);

  const keyOf = (mark: PlacedMark): MarkKey => ({
    eventId: mark.eventId,
    laneIndex: mark.laneIndex,
  });

  // The reading line (W3): where it is now lights up what crosses it; what the panel and the card
  // say, and the address, follow it once it has stayed still.
  const live = view.line;
  const settledLine = useDebounced(live, SETTLE_MS);
  const crossing = useMemo(
    () =>
      new Map(
        live === null ? [] : eventsOnLine(order, live).map((on) => [on.mark.eventId, on.crossing]),
      ),
    [order, live],
  );
  const readingText =
    live === null
      ? ''
      : crossSectionAtText(
          readingAt({ y: live, scale: layout.scale, marks: layout.marks, eventId: cursor, moment }),
        );
  const settledText = useDebounced(readingText, SETTLE_MS);
  const settledAt = useMemo(
    () => (settledText === '' ? null : crossSectionAtSchema.parse(settledText)),
    [settledText],
  );
  const lineAnswer = useCrossSection(release, ids, settledAt);

  const pickedNow = picked !== null && picked.line === settledLine ? picked.key : null;
  const pickedMark =
    pickedNow === null
      ? undefined
      : (order.find(
          (mark) => mark.eventId === pickedNow.eventId && mark.laneIndex === pickedNow.laneIndex,
        ) ?? order.find((mark) => mark.eventId === pickedNow.eventId));
  const focusMark =
    focus === null
      ? undefined
      : (order.find(
          (mark) => mark.eventId === focus.eventId && mark.laneIndex === focus.laneIndex,
        ) ?? order.find((mark) => mark.eventId === focus.eventId));
  const atLine = settledLine === null ? null : eventAtLine(order, settledLine);
  const shownMark = focusMark ?? pickedMark ?? atLine?.mark;

  // The pane shows an event that is drawn, read as a life that takes part in it, else as everyone.
  const openMark = openId === null ? undefined : order.find((mark) => mark.eventId === openId);
  const readAsLane = lives.findIndex((life) => life.id === readAs);
  const perspective = openMark?.sharedWith.includes(readAsLane) === true ? readAsLane : null;
  const openEventId = openMark?.eventId ?? null;
  const perspectiveId = perspective === null ? null : (lives[perspective]?.id ?? null);

  // Where the lives of the weave that are not in the open event were then (FU-84).
  const paneAnswer = useCrossSection(
    release,
    ids,
    openEventId === null ? null : { kind: 'event', eventId: openEventId },
  );
  const absent =
    paneAnswer.status !== 'ready' || openMark === undefined
      ? []
      : lifeLines(paneAnswer.data, comparison, {
          kind: 'event',
          eventId: openMark.eventId,
        }).flatMap((line) => {
          const lane = lives.findIndex((life) => life.id === line.entityId);
          return lane < 0 || openMark.sharedWith.includes(lane)
            ? []
            : [{ lane, words: line.words }];
        });

  /** Where the line is, for the address and the links that leave the weave. */
  const where = addressCursor(settledAt, cursor);
  /** The event to open a life's reading at: the one the line is on, when that life took part in it. */
  const readingEventOf = (life: string): string | undefined =>
    where.eventId !== undefined &&
    comparison.participations.some(
      (part) => part.entityId === life && part.eventId === where.eventId,
    )
      ? where.eventId
      : undefined;
  const lifeViews = lives.map((life): WeaveLifeView => ({
    ...life,
    readHref: hrefs.lifeReading(release, life.id, readingEventOf(life.id)),
    removeHref:
      lives.length < 2
        ? null
        : hrefs.comparison(release, {
            entities: ids.filter((id) => id !== life.id),
            mode,
            zoom,
            ...where,
            sharedOnly,
            bands,
          }),
  }));
  const hrefOf = ({ eventId, laneIndex }: MarkKey) =>
    hrefs.lifeReading(release, lives[laneIndex]?.id ?? '', eventId);

  // The address says where the view is; it changes with the view, never before the first change.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) {
      touched.current = true;
      return;
    }
    window.history.replaceState(
      window.history.state,
      '',
      hrefs.comparison(release, {
        entities: ids,
        mode,
        zoom,
        // The address says where the line is now, so a link opens there.
        ...addressCursor(settledAt, cursor),
        sharedOnly,
        bands,
        ...(openEventId === null ? {} : { open: openEventId }),
        ...(perspectiveId === null ? {} : { as: perspectiveId }),
        // The display choices the link carries stay in the address while they are in force.
        ...displayOverridesOf(window.location.search),
      }),
    );
  }, [release, ids, mode, zoom, cursor, settledAt, sharedOnly, bands, openEventId, perspectiveId]);

  /**
   * Puts a place on the canvas (pixels from its top) on the reading line, smoothly or at once. A
   * reader who asked for less motion always gets it at once.
   */
  const scrollToLine = (y: number, smooth: boolean) => {
    const el = scroller.current;
    if (el === null) {
      return;
    }
    const top = measureLine(el, plane.current, lineEl.current)?.scrollTopFor(y) ?? Math.max(0, y);
    if (smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.scrollTo({ top, behavior: 'smooth' });
    } else {
      el.scrollTop = top;
    }
  };

  // Opens where the link says: at the event being read, else at the date, else the window's start.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null || opened.current) {
      return;
    }
    opened.current = true;
    const onLine = (y: number) => {
      el.scrollTop =
        measureLine(el, plane.current, lineEl.current)?.scrollTopFor(y) ?? Math.max(0, y);
    };
    const mark = order.find((candidate) => candidate.eventId === cursor);
    if (mark !== undefined) {
      onLine((mark.y0 + mark.y1) / 2);
    } else if (initial.date !== null) {
      onLine(
        layout.scale.toPx(initial.date.kind === 'instant' ? initial.date.at : initial.date.from),
      );
    } else if (initial.from !== null) {
      el.scrollTop = Math.max(0, layout.scale.toPx(initial.from) - WINDOW_MARGIN);
    }
    setView(viewOf(el, plane.current, lineEl.current));
  }, [order, cursor, initial.date, initial.from, layout.scale]);

  // A new zoom keeps the moment that was on the reading line on it.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null || anchor.current === null) {
      return;
    }
    el.scrollTop =
      measureLine(el, plane.current, lineEl.current)?.scrollTopFor(
        layout.scale.toPx(anchor.current),
      ) ?? Math.max(0, layout.scale.toPx(anchor.current) - el.clientHeight / 2);
    anchor.current = null;
    setView(viewOf(el, plane.current, lineEl.current));
  }, [layout.scale]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    if (frame.current !== 0) {
      return;
    }
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      setView(viewOf(el, plane.current, lineEl.current));
    });
  };

  /** The moment at `aroundPx` (else the reading line) stays where it is when the scale changes. */
  const holdMoment = (aroundPx?: number) => {
    const el = scroller.current;
    if (el !== null) {
      anchor.current = layout.scale.atPx(
        aroundPx ?? view.line ?? el.scrollTop + el.clientHeight / 2,
      );
    }
  };

  const changeZoom = (level: number, aroundPx?: number) => {
    const next = Math.min(Math.max(Math.round(level), 0), ZOOM_MAX);
    if (next === zoom) {
      return;
    }
    holdMoment(aroundPx);
    setZoom(next);
  };

  /** A band joins the weave or leaves it; it can move the top of the canvas, so the line holds its moment. */
  const toggleBand = (band: WeaveBand) => {
    holdMoment();
    setBands(WEAVE_BANDS.filter((each) => (each === band) !== bands.includes(each)));
  };

  /** Opens an event in the pane, read as the life whose dot it is (in one stream, as everyone). */
  const openEvent = (key: MarkKey, trigger: HTMLElement) => {
    opener.current = trigger;
    setOpenId(key.eventId);
    setReadAs(mode === 'merged' ? EVERYONE : (lives[key.laneIndex]?.id ?? EVERYONE));
    setPicked({ key, line: settledLine });
    setCursor(key.eventId);
    setMoment(null);
  };

  const closePane = useCallback(() => {
    setOpenId(null);
    setReadAs(EVERYONE);
    opener.current?.focus();
    opener.current = null;
  }, []);

  const onActivate = (event: MouseEvent<HTMLElement>, key: MarkKey) => {
    if (!isPlainClick(event)) {
      return;
    }
    event.preventDefault();
    // On a phone the first tap puts the event on the docked card; the card (or a second tap) opens it.
    if (docked && !sameMark(pickedNow, key)) {
      setPicked({ key, line: settledLine });
      setCursor(key.eventId);
      setMoment(null);
      return;
    }
    openEvent(key, event.currentTarget);
  };

  /** Puts the reading line on an event: the card and the panel show it, the pane opens it when it is open. */
  const goTo = (mark: PlacedMark) => {
    setPicked({ key: keyOf(mark), line: settledLine });
    setCursor(mark.eventId);
    setMoment(null);
    if (openEventId !== null) {
      setOpenId(mark.eventId);
    }
    scrollToLine((mark.y0 + mark.y1) / 2, true);
  };

  /**
   * The event Earlier (-1) or Later (1) goes to, one at a time: from the open event, or the one the
   * reader picked, or else from the reading line itself.
   */
  const stepOf = (direction: 1 | -1): PlacedMark | null => {
    const from = openEventId ?? pickedNow?.eventId ?? null;
    return from === null
      ? stepTarget(order, view.line ?? 0, direction, cursor)
      : neighbourMark(order, from, direction);
  };
  const step = (direction: 1 | -1) => {
    const target = stepOf(direction);
    if (target !== null) {
      goTo(target);
    }
  };

  /** "Jump to…": a year puts the line on its first day, an event of the weave on the event. */
  const jump = () => {
    const target = parseJump(jumpText, eventMarks(order), firstEra(currentSettings().dates));
    if (target.kind === 'event') {
      const mark = order.find((candidate) => candidate.eventId === target.eventId);
      if (mark !== undefined) {
        goTo(mark);
        setJumpNote(fillTemplate(text.jump.movedTo, { where: target.title }));
        return;
      }
    } else if (
      target.kind === 'year' &&
      target.window.lower !== null &&
      target.window.upper !== null
    ) {
      setMoment({ kind: 'span', from: target.window.lower, to: target.window.upper });
      setCursor(null);
      setPicked(null);
      scrollToLine(layout.scale.toPx(target.window.lower), true);
      setJumpNote(fillTemplate(text.jump.movedTo, { where: target.label }));
      return;
    }
    setJumpNote(fillTemplate(text.jump.notFound, { text: jumpText.trim() }));
  };

  const crowd = findCrowd(layout.marks, zoom, view);
  const spread = () => {
    if (crowd === null) {
      return;
    }
    if (mode === 'merged') {
      setMode('lanes');
      return;
    }
    changeZoom(crowd.zoom, crowd.centerY);
  };

  const span = viewSpan(zoom, view.bottom - view.top);
  const zoomName = plural(span.count, text.controls.zoom[span.unit]);
  // What the line's panel lists of passages: those whose event, or whose era, could fall in its window.
  const momentPassages = useMemo(() => {
    const window =
      settledAt === null
        ? null
        : momentWindow(settledAt, [...comparison.events, ...passages.events]);
    return window === null ? [] : passagesInWindow(passages, window);
  }, [settledAt, comparison.events, passages]);
  const addHref = hrefs.compare(release, {
    entities: ids,
    ...(where.eventId === undefined ? {} : { eventId: where.eventId }),
    zoom,
  });
  // The table keeps the lives, the filter, and the event the line is on.
  const listHref = hrefs.comparison(release, {
    entities: ids,
    mode,
    sharedOnly,
    bands,
    view: 'list',
    ...(where.eventId === undefined ? {} : { eventId: where.eventId }),
  });
  // The marks drawn wherever they are scrolled to: the open event, the cursor, and the one in focus.
  const keptIds = new Set(
    [openId, cursor, focus?.eventId].filter((eventId) => eventId !== null && eventId !== undefined),
  );
  const previous = stepOf(-1);
  const next = stepOf(1);
  const shownLife = shownMark === undefined ? undefined : lifeViews[shownMark.laneIndex];
  const cursorMark =
    settledAt?.kind === 'event'
      ? (order.find((mark) => mark.eventId === settledAt.eventId) ?? null)
      : null;
  const lineKicker =
    focusMark !== undefined || pickedMark !== undefined || atLine === null
      ? text.dock.kicker
      : {
          definitely: text.dock.onLine,
          possibly: text.dock.possiblyOnLine,
          above: text.dock.above,
          below: text.dock.below,
        }[atLine.place];

  return (
    <div className={styles.view}>
      <div className={styles.controls} role="group" aria-label={text.controls.label}>
        <ViewSwitch
          current="weave"
          weaveHref={hrefs.comparison(release, { entities: ids, mode, sharedOnly, bands })}
          listHref={listHref}
        />
        <Link href={addHref} className={styles.add} aria-label={text.controls.addLifeLabel}>
          {text.controls.addLife}
        </Link>
        <form
          className={styles.jump}
          onSubmit={(event) => {
            event.preventDefault();
            jump();
          }}
        >
          <label>
            <span className="visually-hidden">{text.jump.label}</span>
            <input
              type="search"
              value={jumpText}
              placeholder={text.jump.placeholder}
              onChange={(event) => {
                setJumpText(event.currentTarget.value);
                setJumpNote(null);
              }}
            />
          </label>
          <button type="submit" disabled={jumpText.trim() === ''}>
            {text.jump.button}
          </button>
          <span className={styles.jumpNote} role="status">
            {jumpNote}
          </span>
        </form>
        <div className={styles.segmented} role="group" aria-label={text.controls.layout}>
          {(['lanes', 'merged'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
              }}
            >
              {text.controls[option]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={styles.toggle}
          aria-pressed={sharedOnly}
          onClick={() => {
            setSharedOnly(!sharedOnly);
          }}
        >
          <span className={styles.track} aria-hidden="true" />
          {text.controls.sharedOnly}
        </button>
        <div className={styles.bands} role="group" aria-label={text.controls.bands}>
          {WEAVE_BANDS.map((band) => (
            <button
              key={band}
              type="button"
              className={styles.toggle}
              aria-pressed={bands.includes(band)}
              onClick={() => {
                toggleBand(band);
              }}
            >
              <span className={styles.track} aria-hidden="true" />
              {text.controls[band]}
            </button>
          ))}
        </div>
        <div className={styles.zoom} role="group" aria-label={text.controls.zoom.label}>
          <button
            type="button"
            aria-label={text.controls.zoom.out}
            disabled={zoom === 0}
            onClick={() => {
              changeZoom(zoom - ZOOM_STEP);
            }}
          >
            −
          </button>
          <input
            type="range"
            min={0}
            max={ZOOM_MAX}
            step={1}
            value={zoom}
            aria-label={text.controls.zoom.level}
            aria-valuetext={zoomName}
            onChange={(event) => {
              changeZoom(Number(event.currentTarget.value));
            }}
          />
          <button
            type="button"
            aria-label={text.controls.zoom.in}
            disabled={zoom === ZOOM_MAX}
            onClick={() => {
              changeZoom(zoom + ZOOM_STEP);
            }}
          >
            +
          </button>
          <span className={styles.zoomName} aria-live="polite">
            {zoomName}
          </span>
        </div>
      </div>
      <div className={styles.workspace}>
        <div className={styles.stage}>
          <WeaveCanvas
            release={release}
            layout={layout}
            lives={lifeViews}
            hrefOf={hrefOf}
            focus={focus}
            currentEventId={cursor}
            passageEvents={passageEvents}
            crossing={crossing}
            lineYear={live === null ? null : lineYear(layout.scale, live)}
            planeRef={plane}
            lineRef={lineEl}
            onFocus={setFocus}
            onActivate={onActivate}
            scrollerRef={scroller}
            onScroll={onScroll}
            view={view.measured ? view : null}
            keep={keptIds}
            listHref={listHref}
            onGroup={(group) => {
              changeZoom(group.zoom, (group.y0 + group.y1) / 2);
            }}
            newEventHref={isAuthor ? newEventWithRoute : null}
          />
          {crowd === null ? null : (
            <div className={styles.crowd}>
              <span>{fillTemplate(text.crowd.text, { count: crowd.count })}</span>
              <button type="button" onClick={spread}>
                {text.crowd.spread}
              </button>
            </div>
          )}
        </div>
        {openMark === undefined ? (
          <ReadingPanel
            release={release}
            passages={momentPassages}
            lives={lifeViews}
            comparison={comparison}
            at={settledAt}
            answer={lineAnswer}
            cursorMark={cursorMark}
            onLine={settledLine === null ? [] : eventsOnLine(order, settledLine)}
            nearest={
              settledLine === null
                ? { above: null, below: null }
                : nearestEvents(order, settledLine)
            }
            onPick={goTo}
            canStep={{ earlier: previous !== null, later: next !== null }}
            onStep={step}
          />
        ) : (
          <WeavePane
            release={release}
            mark={openMark}
            lives={lifeViews}
            perspective={perspective}
            absent={absent}
            sheet={docked}
            previous={neighbourMark(order, openMark.eventId, -1)}
            next={neighbourMark(order, openMark.eventId, 1)}
            onPerspective={(lane) => {
              setReadAs(lane === null ? EVERYONE : (lives[lane]?.id ?? EVERYONE));
            }}
            onStep={step}
            onClose={closePane}
          />
        )}
      </div>
      <section className={styles.dock} aria-label={text.dock.label} aria-live="polite">
        <button
          type="button"
          aria-label={text.dock.previous}
          disabled={previous === null}
          onClick={() => {
            step(-1);
          }}
        >
          ‹
        </button>
        {shownMark === undefined || shownLife === undefined ? (
          <p className={styles.dockEmpty}>{text.dock.empty}</p>
        ) : (
          <Link
            href={hrefOf({ eventId: shownMark.eventId, laneIndex: shownMark.laneIndex })}
            className={styles.dockBody}
            onClick={(event) => {
              if (isPlainClick(event)) {
                event.preventDefault();
                openEvent(
                  { eventId: shownMark.eventId, laneIndex: shownMark.laneIndex },
                  event.currentTarget,
                );
              }
            }}
            aria-label={fillTemplate(text.dock.read, {
              title: shownMark.title,
              name: shownLife.name,
            })}
          >
            <span className={styles.dockKicker}>{lineKicker}</span>
            <span className={styles.dockTitle}>{shownMark.title}</span>
            <span className={styles.dockMeta}>
              <span className={styles.dockWho} aria-hidden="true">
                {shownMark.parts.map(({ laneIndex }) => (
                  <span
                    key={laneIndex}
                    className={[
                      styles.dot,
                      styles[`p${String((laneIndex % PIGMENTS) + 1)}`] ?? '',
                    ].join(' ')}
                  />
                ))}
              </span>
              <DateLabel {...shownMark.words} />
            </span>
          </Link>
        )}
        <button
          type="button"
          aria-label={text.dock.next}
          disabled={next === null}
          onClick={() => {
            step(1);
          }}
        >
          ›
        </button>
      </section>
    </div>
  );
}
