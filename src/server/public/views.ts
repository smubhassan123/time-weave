import 'server-only';

import type {
  EntityRecord,
  EventSummary as EventSummaryRow,
  ReleasedParticipation,
  CitedSource,
} from '@/server/repo/public-content';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { PublicExplanation, PublicResolvedEvent } from '@/server/repo/public-timing';
import { labelYears } from '@/shared/calendar';
import type { AxisWindow } from '@/shared/calendar';
import { entityNamesV1Schema, honorificKeySchema, honorifics } from '@/shared/conventions';
import { fillTemplate } from '@/shared/helpers';
import {
  boundKind,
  derivationSchema,
  displayClassSchema,
  entityTypeSchema,
  eventKindSchema,
  roleWording,
  sourceKindSchema,
} from '@/shared/model';
import type {
  Endpoint,
  EventSummary,
  EventTiming,
  NumrangeBounds,
  ParticipantEntity,
  ParticipationSummary,
  Source,
} from '@/shared/model';
import { strings } from '@/shared/strings';

import type { PublicDeps } from './deps';

/**
 * The response parts the routes share: an event's timing, an event as a list shows it, a
 * participation as a mark shows it, and a source.
 */

/** The display classes of the events that are chapters of a life, not events in its reading. */
export const chapterClasses: ReadonlySet<string> = new Set(['phase', 'tenure']);

const sideOrder = ['start.lower', 'start.upper', 'end.lower', 'end.upper'];

/** An event's explanations in a fixed order: start before end, lower before upper. */
export function inOrder(explanations: readonly PublicExplanation[]): PublicExplanation[] {
  const rank = (explanation: PublicExplanation) =>
    sideOrder.indexOf(`${explanation.endpoint}.${explanation.side}`);
  return [...explanations].sort((a, b) => rank(a) - rank(b));
}

/**
 * A bound comes straight from the author's own rule when its derivation is one step by a rule
 * that is not built in (`builtin:…`). The timing has the `source` basis only when every bound
 * of the event does; otherwise it was inferred by the engine through other events or built-in
 * rules, and an event with no bound at all was not dated by anyone.
 */
function isFromSource(explanation: PublicExplanation): boolean {
  const derivation = derivationSchema.safeParse(explanation.chain);
  const [only] = derivation.success ? derivation.data.steps : [];
  return (
    derivation.success &&
    derivation.data.steps.length === 1 &&
    only !== undefined &&
    !only.ruleId.startsWith('builtin:')
  );
}

/**
 * The timing of one event (plan 9.5): its windows as stored, a `status` that is the bound kind
 * of its possible extent, the `basis`, and the first explanation as `explanationId`. There is
 * no display date.
 */
export function timingOf(
  event: PublicResolvedEvent,
  explanations: readonly PublicExplanation[],
): EventTiming {
  const ordered = inOrder(explanations);
  return {
    start: event.start,
    end: event.end,
    status: boundKind(event.possibleExtent),
    basis: ordered.length > 0 && ordered.every(isFromSource) ? 'source' : 'inferred',
    explanationId: ordered[0]?.id ?? null,
  };
}

/** What a step of a reading path reads of an event's timing: all of it, or one end alone. */
export function timingAtEnd(timing: EventTiming, endpoint: Endpoint | null): EventTiming {
  return endpoint === null ? timing : { ...timing, start: timing[endpoint], end: timing[endpoint] };
}

/** The window an event may fall in: from the earliest its start can be to the latest its end can be. */
export function extentOfTiming(timing: Pick<EventTiming, 'start' | 'end'>): NumrangeBounds {
  return {
    lower: timing.start.lower,
    lowerInclusive: timing.start.lowerInclusive,
    upper: timing.end.upper,
    upperInclusive: timing.end.upperInclusive,
  };
}

/** The resolved events with their explanations, by event id. */
export async function loadTimings(
  deps: PublicDeps,
  release: PublishedRelease,
  resolved: readonly PublicResolvedEvent[],
): Promise<Map<string, EventTiming>> {
  const explanations = await deps.repos.timing.explanations(release, resolved);
  return new Map(
    resolved.map((event) => [
      event.eventId,
      timingOf(
        event,
        explanations.filter((explanation) => explanation.eventId === event.eventId),
      ),
    ]),
  );
}

/** An event as a list shows it, from its row and timing. */
export function summaryOf(row: EventSummaryRow, timing: EventTiming): EventSummary {
  return {
    id: row.event_id,
    title: row.title,
    kind: eventKindSchema.parse(row.kind),
    displayClass: displayClassSchema.parse(row.display_class),
    timing,
  };
}

/** The rows as a list shows them, in the order of `resolved`. A row the release does not pin is left out. */
export async function summariesOf(
  deps: PublicDeps,
  release: PublishedRelease,
  resolved: readonly PublicResolvedEvent[],
  rows?: readonly EventSummaryRow[],
): Promise<EventSummary[]> {
  const [found, timings] = await Promise.all([
    rows ??
      deps.repos.content.eventSummaries(
        release,
        resolved.map((event) => event.eventId),
      ),
    loadTimings(deps, release, resolved),
  ]);
  const byId = new Map(found.map((row) => [row.event_id, row]));
  return resolved.flatMap((event) => {
    const row = byId.get(event.eventId);
    const timing = timings.get(event.eventId);
    return row === undefined || timing === undefined ? [] : [summaryOf(row, timing)];
  });
}

/** Participations as marks show them: the role's label (the participation's own, else the role's) and the headline. */
export async function summariesOfParticipations(
  deps: PublicDeps,
  rows: readonly ReleasedParticipation[],
): Promise<ParticipationSummary[]> {
  const roles = await deps.repos.content.roles(rows.map((row) => row.role_key));
  return rows.map((row) => ({
    entityId: row.entity_id,
    eventId: row.event_id,
    role: row.role_key,
    roleLabel: roleWording(row.role_label, roles.get(row.role_key), row.role_key),
    headline: row.headline,
  }));
}

/** The Arabic name and the display forms of an entity's honorific, when it has them. */
export function namesOf(entity: EntityRecord) {
  const names = entityNamesV1Schema.safeParse(entity.version.names);
  const key = honorificKeySchema.safeParse(entity.version.honorific_key);
  return {
    name: entity.version.display_name,
    arabic: names.success ? names.data.arabic : undefined,
    honorific: key.success ? honorifics[key.data].forms : undefined,
  };
}

/** The years of a life in both calendars, as a card and a lane header show them. */
export interface Lifespan {
  readonly ah: string;
  readonly ce: string;
}

/** The years of a life: "570 CE – 632 CE", "b. 570 CE", or nothing when no date is known. */
export function lifespanOf(
  start: AxisWindow | undefined,
  end: AxisWindow | undefined,
  isOngoing: boolean,
): Lifespan | null {
  const label = (calendar: 'ce' | 'hijri') => ({
    start: start === undefined ? null : labelYears(start, calendar),
    end: end === undefined || isOngoing ? null : labelYears(end, calendar),
  });
  const words = strings.home.start.lifespan;
  const compose = ({ start: from, end: to }: { start: string | null; end: string | null }) => {
    if (from !== null && to !== null) {
      return fillTemplate(words.range, { start: from, end: to });
    }
    if (from !== null) {
      return fillTemplate(isOngoing ? words.since : words.born, { start: from });
    }
    return to === null ? null : fillTemplate(words.died, { end: to });
  };
  const ce = label('ce');
  const ah = label('hijri');
  const composedCe = compose(ce);
  if (composedCe === null) {
    return null;
  }
  // A date before 1 AH has no Hijri form. Then the Hijri slot shows the CE years, which
  // is every date the release has, rather than a label with a side missing.
  const hasAllAh = (ce.start === null || ah.start !== null) && (ce.end === null || ah.end !== null);
  return { ce: composedCe, ah: (hasAllAh ? compose(ah) : null) ?? composedCe };
}

export function sourceOf(source: CitedSource, pdfHref: string | null): Source {
  return {
    id: source.source_id,
    kind: sourceKindSchema.parse(source.kind),
    title: source.title,
    author: source.author,
    locator: source.locator,
    citationLocator: source.citation_locator,
    pdfHref,
    url: source.url,
    note: source.note,
  };
}

/** An entity as a participant row names it. */
export function participantEntityOf(entity: EntityRecord): ParticipantEntity {
  const { name, arabic } = namesOf(entity);
  return {
    id: entity.id,
    type: entityTypeSchema.parse(entity.entity_type),
    name,
    arabic: arabic ?? null,
    honorificKey: honorificKeySchema.safeParse(entity.version.honorific_key).data ?? null,
  };
}
