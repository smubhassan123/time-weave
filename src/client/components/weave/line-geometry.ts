/** Where the reading line is, and what it takes to put a time on it. */
export interface LineGeometry {
  /** Pixels from the top of the canvas to the line: the place in the weave it is on. */
  readonly line: number;
  /** The scroll position that puts `y` (pixels from the top of the canvas) on the line. */
  readonly scrollTopFor: (y: number) => number;
}

/**
 * The line over the scroller, from where each of them is on the screen (`top` of their boxes) and
 * how far the scroller is scrolled. The canvas starts below the lives' headers, and the line is
 * fixed over the scroller, so both are measured rather than assumed.
 */
export function geometryOf(top: {
  readonly scroller: number;
  readonly plane: number;
  readonly line: number;
  readonly scrollTop: number;
}): LineGeometry {
  // Where the canvas starts in the scrolled content, and where the line is in the scroller's view.
  const planeInContent = top.plane - top.scroller + top.scrollTop;
  const lineInView = top.line - top.scroller;
  return {
    line: top.line - top.plane,
    scrollTopFor: (y) => Math.max(0, y + planeInContent - lineInView),
  };
}

/** `geometryOf` read from the elements; `null` while the canvas or its line is not drawn. */
export function measureLine(
  scroller: HTMLElement | null,
  plane: HTMLElement | null,
  line: HTMLElement | null,
): LineGeometry | null {
  if (scroller === null || plane === null || line === null) {
    return null;
  }
  return geometryOf({
    scroller: scroller.getBoundingClientRect().top,
    plane: plane.getBoundingClientRect().top,
    line: line.getBoundingClientRect().top,
    scrollTop: scroller.scrollTop,
  });
}
