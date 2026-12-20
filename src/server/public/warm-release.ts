import 'server-only';

import { logMetric } from '@/server/helpers/log-metric';
import { runBeforeDeadline } from '@/server/helpers/run-before-deadline';

import { getReleaseEvent } from './current-event';
import { getReleaseHome } from './current-home';
import { getReleaseLives } from './current-lives';
import { getReleaseTimeline } from './current-release-timeline';
import {
  getReleaseSuggestedPeopleWeaves,
  getReleaseSuggestedWeaves,
} from './current-suggested-weaves';
import { getReleaseWeavePeriods } from './current-weave-periods';
import { listedLives } from './lives';
import type { Lives } from './lives';
import { readLifeOpening } from './read-life';
import { getLifePerson } from './read-person';
import type { ReleaseTimeline } from './release-timeline';

/** How many of a release's lives are warmed: those with the most events to read. */
export const WARM_LIVES = 20;

/** How many reads run at once, so warming cannot flood the database. */
export const WARM_PARALLEL = 4;

/**
 * How long warming may keep starting reads, in milliseconds. A publish may build for 60 s
 * (`maxRuntimeMs`) and the route allows 120 s, so warming is kept to 35 s: it ends 25 s inside the
 * rest even when the build used all of its time, and a read in flight at the deadline is waited
 * for (a read takes a few seconds at most). The pages come first and take a few seconds; the
 * events (M107) have the rest, and any not reached are read when first opened.
 */
export const WARM_BUDGET_MS = 35_000;

/**
 * Fills the per-release caches of the pages a first visitor opens (the home page, the page of
 * all lives, the Weaves page's suggestions, weave v2's periods, timeline and suggestions, and for the `WARM_LIVES` lives with the most events their page and the page they
 * open to read, and then every event of the weave, in the neutral view the tray opens it in), by calling the cached readers the pages call, so the keys are the pages' own.
 * Without it the first visitor of a new release waits 1.5 to 2.5 s per page.
 *
 * It runs in the publish request, after the release is live, never in the background. A read
 * that fails is logged and skipped: warming never fails a publish, and a page not warmed is
 * just read when it is first opened.
 */
export async function warmRelease(
  releaseNumber: number,
  now: () => number = Date.now,
): Promise<void> {
  const started = now();
  const options = { parallel: WARM_PARALLEL, deadline: started + WARM_BUDGET_MS, now };

  const read: { lives?: Lives; timeline?: ReleaseTimeline } = {};
  const first = await runBeforeDeadline(
    [
      () => getReleaseHome(releaseNumber),
      async () => {
        read.lives = await getReleaseLives(releaseNumber);
      },
      () => getReleaseSuggestedWeaves(releaseNumber),
      // Weave v2's landing (M85): the periods, and the suggestions of people only; and the
      // timeline the periods and everyone's events (M94) are read from.
      () => getReleaseWeavePeriods(releaseNumber),
      () => getReleaseSuggestedPeopleWeaves(releaseNumber),
      async () => {
        read.timeline = await getReleaseTimeline(releaseNumber);
      },
    ],
    options,
  );
  // Ties keep the order of the kinds, so the same release always warms the same lives.
  const top = [...(read.lives === undefined ? [] : listedLives(read.lives))]
    .sort((a, b) => b.events - a.events)
    .slice(0, WARM_LIVES);
  const second = await runBeforeDeadline(
    top.flatMap((life) => [
      () => getLifePerson(releaseNumber, life.id),
      () => readLifeOpening(releaseNumber, life.id),
    ]),
    options,
  );

  // Then the events the weave lists: the ones the timeline holds, each read through the reader the route uses.
  const third = await runBeforeDeadline(
    (read.timeline?.events ?? []).map((event) => () => getReleaseEvent(releaseNumber, event.id)),
    options,
  );

  const failures = [...first.failures, ...second.failures, ...third.failures];
  for (const failure of failures) {
    console.warn(
      `Warming release ${String(releaseNumber)} failed: ${failure instanceof Error ? failure.message : String(failure)}`,
    );
  }
  logMetric('release_warm', {
    release: releaseNumber,
    done: first.done + second.done + third.done,
    failed: failures.length,
    skipped: first.skipped + second.skipped + third.skipped,
    events: third.done,
    ms: now() - started,
  });
}
