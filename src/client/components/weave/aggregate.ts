import { ZOOM_MAX } from '@/shared/model';

import { WINDOW_HEIGHT, zoomToFit } from './scale';

/**
 * At overview scale a stretch of the weave can hold more events than any drawing could tell
 * apart. Those are gathered into calendar buckets (plan 10.8): the periods between two ticks of
 * the axis, so a bucket is as fine as the zoom lets the ticks be. An aggregate of events whose
 * dates are uncertain says "events that could fall in this period", never "events that happened
 * here" (plan 10.8, invariant 5), and it is not a total: an event whose window runs across two
 * buckets is counted in both.
 */

/**
 * A bucket is gathered when it holds at least this many events and a row for each of them (a
 * label's height) would be taller than the bucket is.
 */
export const GROUP_MIN = 5;
/** An event that could fall in more buckets than this is a wide window, drawn as its own band. */
const MAX_BUCKETS = 2;

/** An event that may be gathered, as the window its timing allows (pixels from the top). */
export interface Candidate {
  readonly eventId: string;
  /** The lane it is drawn in; in one stream, all of them are 0. */
  readonly lane: number;
  readonly y0: number;
  readonly y1: number;
  /** An event the reader is at or has open stays drawn on its own, though it is counted. */
  readonly kept: boolean;
}

/** A tick of the axis, the start of a bucket. */
export interface Boundary {
  readonly y: number;
  readonly value: string;
  readonly label: string;
}

/** A gathered bucket of one lane. */
export interface Group {
  readonly lane: number;
  readonly y0: number;
  readonly y1: number;
  /** The events that could fall in the bucket, those drawn on their own among them. */
  readonly count: number;
  /** The ticks the bucket lies between, for its words. */
  readonly from: string;
  readonly to: string;
  /** The zoom level that fits the bucket to a screen, always closer than the current one. */
  readonly zoom: number;
}

/** The index of the bucket that holds `y` (the last boundary at or above it), or -1 for none. */
function bucketAt(boundaries: readonly Boundary[], y: number): number {
  let low = 0;
  let high = boundaries.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((boundaries[middle]?.y ?? Infinity) <= y) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return (boundaries[low]?.y ?? Infinity) <= y && low < boundaries.length - 1 ? low : -1;
}

/**
 * Finds the buckets too crowded to draw event by event, and the events that are then left out of
 * the drawing. `row` is the height one drawn event needs. Nothing is gathered at the closest
 * zoom, where no more room can be had, nor an event that is open on a side or may fall in more
 * than `MAX_BUCKETS` buckets, nor one without its window on the ticks. An event is left out only
 * when every bucket it could fall in is gathered, and never when `kept`.
 */
export function groupDense(
  candidates: readonly Candidate[],
  boundaries: readonly Boundary[],
  zoom: number,
  row: number,
): { readonly groups: Group[]; readonly grouped: ReadonlySet<string> } {
  const none = { groups: [], grouped: new Set<string>() };
  if (zoom >= ZOOM_MAX) {
    return none;
  }
  // The buckets each event could fall in, and the events of each bucket (by lane and bucket).
  const members = new Map<string, Candidate[]>();
  const spans = new Map<Candidate, [number, number]>();
  const keyOf = (lane: number, bucket: number) => `${String(lane)}:${String(bucket)}`;
  for (const candidate of candidates) {
    const first = bucketAt(boundaries, candidate.y0);
    const last = bucketAt(boundaries, candidate.y1);
    if (first < 0 || last < first || last - first >= MAX_BUCKETS) {
      continue;
    }
    spans.set(candidate, [first, last]);
    for (let bucket = first; bucket <= last; bucket += 1) {
      const key = keyOf(candidate.lane, bucket);
      members.set(key, [...(members.get(key) ?? []), candidate]);
    }
  }
  const isDense = (lane: number, bucket: number) => {
    const count = members.get(keyOf(lane, bucket))?.length ?? 0;
    const height = (boundaries[bucket + 1]?.y ?? 0) - (boundaries[bucket]?.y ?? 0);
    return count >= GROUP_MIN && count * row > height;
  };

  const groups = [...members.entries()].flatMap(([key, held]): Group[] => {
    const [lane = 0, bucket = 0] = key.split(':').map(Number);
    const start = boundaries[bucket];
    const end = boundaries[bucket + 1];
    if (start === undefined || end === undefined || !isDense(lane, bucket)) {
      return [];
    }
    return [
      {
        lane,
        y0: start.y,
        y1: end.y,
        count: held.length,
        from: start.label,
        to: end.label,
        zoom: Math.min(
          Math.max(zoomToFit(start.value, end.value, WINDOW_HEIGHT), zoom + 1),
          ZOOM_MAX,
        ),
      },
    ];
  });
  const grouped = new Set(
    [...spans.entries()].flatMap(([candidate, [first, last]]) =>
      !candidate.kept &&
      Array.from({ length: last - first + 1 }, (_, at) => first + at).every((bucket) =>
        isDense(candidate.lane, bucket),
      )
        ? [candidate.eventId]
        : [],
    ),
  );
  return { groups: groups.sort((a, b) => a.y0 - b.y0 || a.lane - b.lane), grouped };
}
