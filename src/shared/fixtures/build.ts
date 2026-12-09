import { AXIS_POLICY_ID } from '@/shared/calendar';
import type { EntityNamesV1 } from '@/shared/conventions';
import type {
  AccountField,
  DateOriginal,
  DateRuleFields,
  DisplayClass,
  EntityType,
  NumrangeBounds,
  ParticipationVersion,
  ProductRule,
} from '@/shared/model';
import { boundKind, normalizeProductRule, RICH_TEXT_SCHEMA_VERSION } from '@/shared/model';

import type {
  Cause,
  ExpectedWindow,
  FixtureEntity,
  FixtureEvent,
  FixtureRule,
  PointRef,
} from './types';

/** Shorthand for the two points of an event. */
export const start = (eventId: string): PointRef => ({ eventId, endpoint: 'start' });
export const end = (eventId: string): PointRef => ({ eventId, endpoint: 'end' });

/**
 * A window as the ADR 0003 bound object. `flags` says which sides are inclusive, as in
 * PostgreSQL: `'[)'` (a bucket), `'[]'` (an exact instant), `'()'`, `'(]'`. A `null` side is
 * unbounded and never inclusive.
 */
export function range(
  lower: string | null,
  upper: string | null,
  flags: '[)' | '[]' | '()' | '(]' = '[)',
): NumrangeBounds {
  return {
    lower,
    lowerInclusive: lower !== null && flags.startsWith('['),
    upper,
    upperInclusive: upper !== null && flags.endsWith(']'),
  };
}

/** The window of no bound at all: the date is not known (plan 5.4), not "empty". */
export const UNBOUNDED = range(null, null, '()');

/** An expected window with its bound kind derived by the model's one rule. */
export function windowOf(point: PointRef, window: NumrangeBounds): ExpectedWindow {
  return { point, window, kind: boundKind(window) };
}

// Records --------------------------------------------------------------------------------------

export function momentaryEvent(id: string, title: string): FixtureEvent {
  return {
    id,
    version: {
      eventId: id,
      title,
      titleAr: null,
      summary: null,
      body: null,
      kind: 'momentary',
      displayClass: 'event',
      placeId: null,
      look: 'default',
    },
  };
}

export function durationEvent(
  id: string,
  title: string,
  displayClass: DisplayClass = 'event',
): FixtureEvent {
  const event = momentaryEvent(id, title);
  return { id, version: { ...event.version, kind: 'duration', displayClass } };
}

interface EntityOptions {
  type?: EntityType;
  names?: Omit<EntityNamesV1, 'version' | 'english'>;
  honorificKey?: string;
  ongoing?: boolean;
}

/** An entity and its lifespan event, created together (plan 2.2). */
export function entityWithLifespan(
  id: string,
  lifespanEventId: string,
  english: string,
  options: EntityOptions = {},
): { entity: FixtureEntity; lifespan: FixtureEvent } {
  const entity: FixtureEntity = {
    id,
    type: options.type ?? 'person',
    lifespanEventId,
    version: {
      entityId: id,
      displayName: english,
      names: { version: 1, english, ...options.names },
      aliases: [],
      summary: null,
      about: null,
      isOngoing: options.ongoing ?? false,
      honorificKey: options.honorificKey ?? null,
      avatarKey: null,
      imageryPolicy: 'default',
    },
  };
  return { entity, lifespan: durationEvent(lifespanEventId, `Life of ${english}`, 'lifespan') };
}

/** A short account: one paragraph of plain text. */
export function account(text: string): AccountField {
  return {
    schemaVersion: RICH_TEXT_SCHEMA_VERSION,
    doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
  };
}

export function participation(
  entityId: string,
  eventId: string,
  roleKey: string,
  extra: Partial<ParticipationVersion> = {},
): ParticipationVersion {
  return {
    entityId,
    eventId,
    roleKey,
    roleLabel: null,
    headline: null,
    narrative: null,
    editorialOrder: 0,
    impliedRulesEnabled: true,
    ...extra,
  };
}

export function causeOf(parts: Partial<Cause> = {}): Cause {
  return { authorRuleIds: [], participations: [], builtIn: [], ...parts };
}

// Rules ----------------------------------------------------------------------------------------

/** A rule the author enters (plan 5.8), stored the way `normalizeProductRule` stores it. */
export function rule(id: string, product: ProductRule): FixtureRule {
  return { id, rule: normalizeProductRule(product) };
}

/** The saved fields of a date whose window was normalized (plan 5.4). */
export function normalizedDate(
  originalText: string,
  original: DateOriginal,
  bound: NumrangeBounds,
  approximate = false,
): DateRuleFields {
  return {
    originalText,
    normalizationState: 'normalized',
    normalizationPolicyVersion: AXIS_POLICY_ID,
    definition: { original, bound, approximate },
  };
}

/**
 * A date rule on an event's occurrence (a momentary event) or on one endpoint. The window is
 * written out by hand in each fixture and checked against the calendar module by a test.
 */
export function dateRule(
  id: string,
  target: PointRef | { eventId: string },
  date: DateRuleFields,
): FixtureRule {
  return rule(id, { kind: 'endpoint_date', x: target, date });
}
