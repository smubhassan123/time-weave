import type { Group } from './aggregate';
import type {
  BandLayout,
  PlacedLabel,
  PlacedMark,
  PlacedTick,
  Range,
  Stitch,
  WeaveLayout,
  Wash,
} from './layout';
import { labelBox } from './layout';
import { WINDOW_HEIGHT } from './scale';

/** The part of the canvas that is scrolled into sight, in pixels from its top. */
export interface View {
  readonly top: number;
  readonly bottom: number;
}

/** What the canvas draws: the parts of a layout that are in or near the view. */
export interface Slice {
  readonly marks: readonly PlacedMark[];
  readonly labels: readonly PlacedLabel[];
  readonly stitches: readonly Stitch[];
  readonly washes: readonly Wash[];
  readonly ticks: readonly PlacedTick[];
  readonly groups: readonly Group[];
  readonly bands: readonly BandLayout[];
}

/**
 * What is near the view: a screen of canvas (at least `WINDOW_HEIGHT` pixels, for a view that has
 * no height yet) above and below it. `null` (the view is not measured yet) is everything.
 */
export function nearView(view: View | null): (range: Range) => boolean {
  if (view === null) {
    return () => true;
  }
  const margin = Math.max(view.bottom - view.top, WINDOW_HEIGHT);
  const top = view.top - margin;
  const bottom = view.bottom + margin;
  return ({ y0, y1 }) => y1 >= top && y0 <= bottom;
}

/**
 * Only what is in the view, and a screen of canvas (at least `WINDOW_HEIGHT` pixels, for a view
 * that has no height yet) above and below it, is drawn (plan 10.8): a weave of thousands of events
 * is as light to scroll as a small one. The plane keeps its full height, so the scrollbar and every position stay where they are. The marks of the events in
 * `keep` (the one open, the one the reading line was put on, the one in focus) are always drawn, so
 * the pane and the keyboard never lose their element. The threads are one path for each life and
 * are always drawn. `null` (the view is not measured yet, as in the page the server sends) is
 * the whole layout.
 */
export function visibleSlice(
  layout: WeaveLayout,
  view: View | null,
  keep: ReadonlySet<string>,
): Slice {
  if (view === null) {
    return layout;
  }
  const near = nearView(view);
  const kept = (eventId: string) => keep.has(eventId);
  return {
    marks: layout.marks.filter((mark) => near(mark) || kept(mark.eventId)),
    labels: layout.labels.filter((label) => near(labelBox(label)) || kept(label.eventId)),
    stitches: layout.stitches.filter((stitch) => near(stitch) || kept(stitch.eventId)),
    washes: layout.washes.filter(near),
    ticks: layout.ticks.filter((tick) => near({ y0: tick.y, y1: tick.y })),
    groups: layout.groups.filter(near),
    bands: layout.bands.map((band) => ({
      ...band,
      marks: band.marks.filter(near),
      spans: band.spans.filter(near),
      groups: band.groups.filter(near),
      labels: band.labels.filter((label) => near(labelBox(label))),
    })),
  };
}
