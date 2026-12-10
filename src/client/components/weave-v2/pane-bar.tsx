'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent, RefObject } from 'react';

import { strings } from '@/shared/strings';

import styles from './pane-bar.module.css';
import { PANE_MIN, PANE_STEP, clampPaneWidth, paneMax } from './pane-width';

/**
 * The bar between the canvas and the event pane (M88, design 1b). A pointer drags it, and with it
 * focused the left and right arrow keys move it 24px: left widens the pane, right narrows it.
 * The width it asks for is held between the pane's least and what leaves the canvas its room
 * (`clampPaneWidth`). `paneRef` is the pane beside it, whose width it reads when a move starts, so
 * the width the pane has (its starting width, held by its stylesheet) is where a move begins; and
 * `width` is the width last set, which says when to read the sizes again for the bar's values.
 */
export function PaneBar({
  paneRef,
  width,
  onWidth,
}: {
  readonly paneRef: RefObject<HTMLElement | null>;
  readonly width: number | null;
  readonly onWidth: (width: number) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ readonly x: number; readonly width: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [size, setSize] = useState({ now: 0, total: 0 });

  /** The pane's width and the row's, as they are now. */
  const measure = useCallback(
    () => ({
      now: paneRef.current?.offsetWidth ?? 0,
      total: bar.current?.parentElement?.clientWidth ?? 0,
    }),
    [paneRef],
  );

  // Read again once the pane is in the page, when it is moved, and when the window resizes.
  useEffect(() => {
    const sample = () => {
      setSize(measure());
    };
    sample();
    window.addEventListener('resize', sample);
    return () => {
      window.removeEventListener('resize', sample);
    };
  }, [measure, width]);

  const move = (to: number) => {
    onWidth(clampPaneWidth(to, measure().total));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowLeft' ? PANE_STEP : event.key === 'ArrowRight' ? -PANE_STEP : 0;
    if (step === 0) {
      return;
    }
    event.preventDefault();
    move(measure().now + step);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width: measure().now };
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current !== null) {
      move(drag.current.width + drag.current.x - event.clientX);
    }
  };

  const end = () => {
    drag.current = null;
    setDragging(false);
  };

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a focusable separator is the window splitter pattern, a widget these rules do not know
    <div
      ref={bar}
      role="separator"
      aria-orientation="vertical"
      aria-label={strings.weavesV2.pane.resize}
      aria-valuenow={size.now}
      aria-valuemin={PANE_MIN}
      aria-valuemax={paneMax(size.total)}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- as above
      tabIndex={0}
      className={styles.bar}
      data-dragging={dragging ? '' : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}
