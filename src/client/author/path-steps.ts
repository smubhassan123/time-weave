import { fillTemplate } from '@/shared/helpers';
import type { EventListItem, PathEditorOptions, PathPart } from '@/shared/model';
import { strings } from '@/shared/strings';

import { hasStep } from './path-form';
import type { StepDraft } from './path-form';
import { inTimelineOrder } from './path-timing';
import type { TimingOfEvents } from './path-timing';

const text = strings.author.path.editor;

type Step = Pick<StepDraft, 'eventId' | 'endpoint'>;

/** What the path editor's pickers and previews read: everyone, every event, and their parts. */
export type PathWorld = Pick<PathEditorOptions, 'entities' | 'events' | 'lifespans' | 'parts'>;

const eventOf = (world: PathWorld, eventId: string): EventListItem | undefined =>
  world.events.find((event) => event.id === eventId);

/** The display name of an entity, or `null` for no one (or someone who is no longer here). */
export const nameOfEntity = (world: PathWorld, entityId: string | null): string | null =>
  entityId === null
    ? null
    : (world.entities.find((entity) => entity.id === entityId)?.displayName ?? null);

/** A step's heading: the event's title, or "Birth of …" and "Death of …" for a lifespan point. */
export function stepTitle(world: PathWorld, step: Step): string {
  const event = eventOf(world, step.eventId);
  if (event === undefined) {
    return text.steps.unknownEvent;
  }
  if (step.endpoint === null || event.lifespanOf === null) {
    return event.title;
  }
  const words = text.steps.lifespan[step.endpoint];
  return fillTemplate(event.lifespanOf.entityType === 'person' ? words.person : words.other, {
    name: event.lifespanOf.name,
  });
}

/** The Arabic title of a step's event when the step is the whole event; lifespan points have none. */
export const stepTitleAr = (world: PathWorld, step: Step): string | null =>
  step.endpoint === null ? (eventOf(world, step.eventId)?.titleAr ?? null) : null;

/** The lifespan event of an entity, whose two ends a step can point at; `null` when it has none. */
export const lifespanEventOf = (world: PathWorld, entityId: string): string | null =>
  world.lifespans.find((lifespan) => lifespan.entityId === entityId)?.eventId ?? null;

/**
 * The events of one entity's timeline that the path does not have yet, earliest first (the
 * workspace timeline's order, which never guesses where an undated event goes). Its lifespan is
 * left out: births and deaths are added on purpose.
 */
export function timelineEventIds(
  world: PathWorld,
  steps: readonly StepDraft[],
  entityId: string,
  timing: TimingOfEvents,
): string[] {
  return inTimelineOrder(
    world.events
      .filter(
        (event) =>
          event.lifespanOf === null &&
          event.participantIds.includes(entityId) &&
          !hasStep(steps, event.id, null),
      )
      .map((event) => event.id),
    timing,
  );
}

/** The first step in an event the perspective shares with others, to show what "as" means. */
export function sharedStepExample(
  world: PathWorld,
  steps: readonly StepDraft[],
  entityId: string,
): string | null {
  const shared = steps.find((step) => {
    const event = eventOf(world, step.eventId);
    return (
      step.endpoint === null &&
      event !== undefined &&
      event.participantIds.includes(entityId) &&
      event.participantIds.length > 1
    );
  });
  return shared === undefined ? null : stepTitle(world, shared);
}

/** What a step reads as in the aside: the part of whoever it is read as, and the others' parts. */
export type StepPreview =
  /** A lifespan point: `name` is whose life it is. */
  | { readonly kind: 'lifespan'; readonly title: string; readonly name: string | null }
  | {
      readonly kind: 'event';
      readonly title: string;
      /** Whose eyes, or `null` for no one in particular. */
      readonly name: string | null;
      readonly own: readonly PathPart[];
      readonly others: readonly PathPart[];
    };

/** The step as readers will see it, read as `entityId` (the step's own perspective, else the path's). */
export function previewOfStep(world: PathWorld, step: Step, entityId: string | null): StepPreview {
  const title = stepTitle(world, step);
  const name = nameOfEntity(world, entityId);
  if (step.endpoint !== null) {
    return {
      kind: 'lifespan',
      title,
      name: eventOf(world, step.eventId)?.lifespanOf?.name ?? null,
    };
  }
  const parts = world.parts.filter((part) => part.eventId === step.eventId);
  return {
    kind: 'event',
    title,
    name,
    own: parts.filter((part) => entityId !== null && part.entityId === entityId),
    others: parts.filter((part) => part.entityId !== entityId),
  };
}
