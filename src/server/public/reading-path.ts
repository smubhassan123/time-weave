import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { labelDateYears } from '@/shared/calendar';
import type { DateWords } from '@/shared/calendar';
import { entityTypeConventions } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import { entityTypeSchema, stepPerspective } from '@/shared/model';
import type { Endpoint, PathItem, ReadingStep, Source } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { PublicDeps } from './deps';
import { getPath } from './paths';
import { extentOfTiming, timingAtEnd } from './views';

/** A step of a reading path in the contents: what the rail lists, and what the step opens. */
export interface PathStepRow extends ReadingStep {
  /** The step's item id: the address of the step, whatever its position. */
  readonly id: string;
  readonly title: string;
  /** The years of the event, or of the one end the step is at; `null` when it has none. */
  readonly years: DateWords | null;
  readonly eventId: string;
  readonly endpoint: Endpoint | null;
  /** Whose eyes the step is read through; `null`: no one in particular. */
  readonly perspective: string | null;
  /** The author's note on the step, as published HTML. */
  readonly noteHtml: string | null;
  /** The sources the note cites. */
  readonly noteSources: readonly Source[];
}

/** A reading path as the reading pages show it (the rail and the steps), in the author's order. */
export interface ReadingPathContents {
  readonly release: number;
  readonly id: string;
  readonly title: string;
  readonly summary: string | null;
  readonly steps: readonly PathStepRow[];
}

/**
 * The steps of a reading path (`getPath`) as the reading pages list them. A step at one end of a
 * life is titled by it ("Birth of Abu Bakr") and dated by that end alone; the other steps are
 * the events as they are titled and dated.
 */
export async function getReadingPath(
  deps: PublicDeps,
  release: PublishedRelease,
  pathId: string,
): Promise<ReadingPathContents> {
  const path = await getPath(deps, release, pathId);
  const owners = await deps.repos.content.lifespanOwners(
    release,
    path.items.flatMap((item) => (item.endpoint === null ? [] : [item.eventId])),
  );
  const titleOf = ({ endpoint, event }: PathItem): string => {
    const owner = owners.find((entity) => entity.lifespan_event_id === event.id);
    if (endpoint === null || owner === undefined) {
      return event.title;
    }
    const type = entityTypeSchema.parse(owner.entity_type);
    return fillTemplate(strings.reading.path.lifespanStep, {
      point: entityTypeConventions[type].lifespan[endpoint].label,
      name: owner.version.display_name,
    });
  };
  return {
    release: release.number,
    id: pathId,
    title: path.title,
    summary: path.summary,
    steps: path.items.map((item) => ({
      id: item.itemId,
      chapterId: null,
      periodId: null,
      title: titleOf(item),
      years: labelDateYears(extentOfTiming(timingAtEnd(item.event.timing, item.endpoint))),
      eventId: item.eventId,
      endpoint: item.endpoint,
      perspective: stepPerspective(path, item),
      noteHtml: item.narrativeHtml,
      noteSources: item.noteSources,
    })),
  };
}
