'use client';

import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, UIEvent } from 'react';

import { useIsAuthor } from '@/client/api/use-is-author';
import { newEventRoute } from '@/client/author/author-routes';
import { useMediaQuery } from '@/client/helpers/use-media-query';
import { fillTemplate, plural } from '@/shared/helpers';
import { EVERYONE, ZOOM_MAX, hrefs } from '@/shared/model';
import type { ComparisonResponse, ComparisonState } from '@/shared/model';
import { strings } from '@/shared/strings';

import { DateLabel } from '../date-label';

import { findCrowd } from './crowd';
import { focusOrder, neighbourMark } from './focus-order';
import { PIGMENTS, defaultZoom, layoutWeave } from './layout';
import { viewSpan, zoomToFit } from './scale';
import { WeaveCanvas } from './weave-canvas';
import type { MarkKey, WeaveLifeView } from './weave-canvas';
import { WeavePane } from './weave-pane';
import styles from './weave-view.module.css';

const text = strings.weave;

/** How many zoom levels the − and + buttons move: about 1.6 times closer, as in W3. */
const ZOOM_STEP = 10;
/** A link's window is fitted to about a screen of this height before the screen is measured. */
const WINDOW_HEIGHT = 640;
/** The space left above the start of a link's window, so it is not under the lane headers. */
const WINDOW_MARGIN = 96;
/** Where in the visible stretch an event is put when the weave scrolls to it. */
const READING_FRACTION = 0.4;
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
  /** The view the link asked for (plan 9.6). */
  readonly initial: {
    readonly mode: ComparisonState['mode'];
    readonly zoom: number | null;
    readonly sharedOnly: boolean;
    readonly eventId: string | null;
    /** The event open in the pane, and the entity it is read as (an id, or `everyone`). */
    readonly open: string | null;
    readonly as: string;
    readonly from: string | null;
    readonly to: string | null;
  };
}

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
export function WeaveView({ release, comparison, lives, ongoing, initial }: WeaveViewProps) {
  const [zoom, setZoom] = useState(
    () =>
      initial.zoom ??
      (initial.from !== null && initial.to !== null
        ? zoomToFit(initial.from, initial.to, WINDOW_HEIGHT)
        : defaultZoom(comparison)),
  );
  const [mode, setMode] = useState(initial.mode);
  const [sharedOnly, setSharedOnly] = useState(initial.sharedOnly);
  const [cursor, setCursor] = useState(initial.open ?? initial.eventId);
  const [openId, setOpenId] = useState(initial.open);
  const [readAs, setReadAs] = useState(initial.as);
  const [focus, setFocus] = useState<MarkKey | null>(null);
  const [picked, setPicked] = useState<MarkKey | null>(null);
  const [view, setView] = useState({ top: 0, bottom: WINDOW_HEIGHT });
  const isAuthor = useIsAuthor();
  const docked = useMediaQuery(DOCKED_QUERY);

  const scroller = useRef<HTMLDivElement>(null);
  const anchor = useRef<string | null>(null);
  const opened = useRef(false);
  const frame = useRef(0);
  const opener = useRef<HTMLElement | null>(null);

  const ongoingIds = useMemo(() => new Set(ongoing), [ongoing]);
  const layout = useMemo(
    () => layoutWeave(comparison, ongoingIds, { zoom, mode, sharedOnly }),
    [comparison, ongoingIds, zoom, mode, sharedOnly],
  );
  const order = useMemo(() => focusOrder(layout.marks), [layout.marks]);
  const ids = useMemo(() => lives.map((life) => life.id), [lives]);

  const markOf = (eventId: string | null): MarkKey | null => {
    const mark = order.find((candidate) => candidate.eventId === eventId);
    return mark === undefined ? null : { eventId: mark.eventId, laneIndex: mark.laneIndex };
  };
  const cursorMark = markOf(cursor);
  const shown = focus ?? picked ?? cursorMark;
  const shownMark =
    shown === null
      ? undefined
      : (order.find(
          (mark) => mark.eventId === shown.eventId && mark.laneIndex === shown.laneIndex,
        ) ?? order.find((mark) => mark.eventId === shown.eventId));

  // The pane shows an event that is drawn, read as a life that takes part in it, else as everyone.
  const openMark = openId === null ? undefined : order.find((mark) => mark.eventId === openId);
  const readAsLane = lives.findIndex((life) => life.id === readAs);
  const perspective = openMark?.sharedWith.includes(readAsLane) === true ? readAsLane : null;
  const openEventId = openMark?.eventId ?? null;
  const perspectiveId = perspective === null ? null : (lives[perspective]?.id ?? null);

  /** The event to open a life's reading at: the one being read, when that life took part in it. */
  const readingAt = (life: string): string | undefined =>
    cursor !== null &&
    comparison.participations.some((part) => part.entityId === life && part.eventId === cursor)
      ? cursor
      : undefined;
  const lifeViews = lives.map((life): WeaveLifeView => ({
    ...life,
    readHref: hrefs.lifeReading(release, life.id, readingAt(life.id)),
    removeHref:
      lives.length < 2
        ? null
        : hrefs.comparison(release, {
            entities: ids.filter((id) => id !== life.id),
            mode,
            zoom,
            ...(cursor === null ? {} : { eventId: cursor }),
            sharedOnly,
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
        ...(cursor === null ? {} : { eventId: cursor }),
        sharedOnly,
        ...(openEventId === null ? {} : { open: openEventId }),
        ...(perspectiveId === null ? {} : { as: perspectiveId }),
      }),
    );
  }, [release, ids, mode, zoom, cursor, sharedOnly, openEventId, perspectiveId]);

  const scrollTo = (y: number) => {
    scroller.current?.scrollTo({
      top: Math.max(0, y - (scroller.current.clientHeight || WINDOW_HEIGHT) * READING_FRACTION),
      behavior: 'smooth',
    });
  };

  // Opens where the link says: at the event being read, else at the start of the window.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null || opened.current) {
      return;
    }
    opened.current = true;
    const mark = order.find((candidate) => candidate.eventId === cursor);
    if (mark !== undefined) {
      el.scrollTop = Math.max(0, (mark.y0 + mark.y1) / 2 - el.clientHeight * READING_FRACTION);
    } else if (initial.from !== null) {
      el.scrollTop = Math.max(0, layout.scale.toPx(initial.from) - WINDOW_MARGIN);
    }
    setView({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight });
  }, [order, cursor, initial.from, layout.scale]);

  // A new zoom keeps the moment that was in the middle of the screen in the middle.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null || anchor.current === null) {
      return;
    }
    el.scrollTop = Math.max(0, layout.scale.toPx(anchor.current) - el.clientHeight / 2);
    anchor.current = null;
    setView({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight });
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
      setView({ top: el.scrollTop, bottom: el.scrollTop + el.clientHeight });
    });
  };

  const changeZoom = (level: number, aroundPx?: number) => {
    const next = Math.min(Math.max(Math.round(level), 0), ZOOM_MAX);
    const el = scroller.current;
    if (next === zoom) {
      return;
    }
    if (el !== null) {
      anchor.current = layout.scale.atPx(aroundPx ?? el.scrollTop + el.clientHeight / 2);
    }
    setZoom(next);
  };

  /** Opens an event in the pane, read as the life whose dot it is (in one stream, as everyone). */
  const openEvent = (key: MarkKey, trigger: HTMLElement) => {
    opener.current = trigger;
    setOpenId(key.eventId);
    setReadAs(mode === 'merged' ? EVERYONE : (lives[key.laneIndex]?.id ?? EVERYONE));
    setPicked(key);
    setCursor(key.eventId);
  };

  const closePane = useCallback(() => {
    setOpenId(null);
    setReadAs(EVERYONE);
    opener.current?.focus();
    opener.current = null;
  }, []);

  useEffect(() => {
    if (openEventId === null) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePane();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [openEventId, closePane]);

  const onActivate = (event: MouseEvent<HTMLElement>, key: MarkKey) => {
    if (!isPlainClick(event)) {
      return;
    }
    event.preventDefault();
    // On a phone the first tap puts the event on the docked card; the card (or a second tap) opens it.
    if (docked && !sameMark(picked, key)) {
      setPicked(key);
      setCursor(key.eventId);
      return;
    }
    openEvent(key, event.currentTarget);
  };

  /** Moves the dock, or the pane when one is open, to the event before or after, and scrolls there. */
  const step = (direction: 1 | -1) => {
    const from = openEventId ?? shown?.eventId;
    const next = from === undefined ? null : neighbourMark(order, from, direction);
    if (next === null) {
      return;
    }
    const key = { eventId: next.eventId, laneIndex: next.laneIndex };
    setPicked(key);
    setCursor(next.eventId);
    if (openEventId !== null) {
      setOpenId(next.eventId);
    }
    scrollTo((next.y0 + next.y1) / 2);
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
  const addHref = hrefs.compare(release, {
    entities: ids,
    ...(cursor === null ? {} : { eventId: cursor }),
    zoom,
  });
  const previous = shown === null ? null : neighbourMark(order, shown.eventId, -1);
  const next = shown === null ? null : neighbourMark(order, shown.eventId, 1);
  const shownLife = shownMark === undefined ? undefined : lifeViews[shownMark.laneIndex];

  return (
    <div className={styles.view}>
      <div className={styles.controls} role="group" aria-label={text.controls.label}>
        <Link href={addHref} className={styles.add} aria-label={text.controls.addLifeLabel}>
          {text.controls.addLife}
        </Link>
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
            onFocus={setFocus}
            onActivate={onActivate}
            scrollerRef={scroller}
            onScroll={onScroll}
            newEventHref={isAuthor ? newEventRoute : null}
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
        {openMark === undefined ? null : (
          <WeavePane
            release={release}
            mark={openMark}
            lives={lifeViews}
            perspective={perspective}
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
            <span className={styles.dockKicker}>
              {sameMark(shown, cursorMark) && picked === null
                ? text.dock.current
                : text.dock.kicker}
            </span>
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
