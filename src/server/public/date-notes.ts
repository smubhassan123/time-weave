import 'server-only';

import type { ReleasedDateRule } from '@/server/repo/public-content';
import { compareText } from '@/shared/helpers';
import { dateDefinitionSchema, endpointSchema, sourcePrecisionSchema } from '@/shared/model';
import type { DateNote, DateWording, Endpoint } from '@/shared/model';

/**
 * What the release's date rules say beside an event's bounds (plan 10.3): the precision of a
 * momentary event's own date, approximate wording, and dates not yet interpreted. A rule's
 * bounds are already in the event's timing (the engine solved them with the rest), so nothing
 * here adds, moves, or guesses a bound.
 */
export function dateNotesOf(rules: readonly ReleasedDateRule[]): Record<string, DateNote> {
  const notes = new Map<string, DateNote>();
  for (const rule of [...rules].sort((a, b) => compareText(a.rule_id, b.rule_id))) {
    const definition = dateDefinitionSchema.parse(rule.definition);
    const wording: DateWording = {
      endpoint: endpointSchema.nullable().parse(rule.event_a_endpoint),
      text: rule.original_text,
    };
    const held = notes.get(rule.event_a_id) ?? { precision: null, approximate: [], pending: [] };
    // A date given a tolerance ("around 1250, give or take 5 years") is a window the author
    // chose, not a known year, so only a plain normalized occurrence date has a precision.
    const precision =
      rule.kind === 'occurrence_window' &&
      rule.normalization_state === 'normalized' &&
      !definition.approximate
        ? sourcePrecisionSchema.parse(rule.source_precision)
        : null;
    const note: DateNote = {
      precision: held.precision ?? precision,
      approximate: definition.approximate ? [...held.approximate, wording] : held.approximate,
      pending: rule.normalization_state === 'pending' ? [...held.pending, wording] : held.pending,
    };
    if (note.precision !== null || note.approximate.length > 0 || note.pending.length > 0) {
      notes.set(rule.event_a_id, note);
    }
  }
  return Object.fromEntries(notes);
}

/**
 * The date rules of an event, in rule id order. `endpoint` keeps only the rules of that end (a
 * birth or a death); `null` keeps every one of the event's.
 */
export function dateRulesOf(
  rules: readonly ReleasedDateRule[],
  eventId: string,
  endpoint: Endpoint | null,
): ReleasedDateRule[] {
  return [...rules]
    .filter(
      (rule) =>
        rule.event_a_id === eventId && (endpoint === null || rule.event_a_endpoint === endpoint),
    )
    .sort((a, b) => compareText(a.rule_id, b.rule_id));
}

/**
 * The author's own wordings of an event's dates ("Rabīʿ al-Awwal, in the Year of the
 * Elephant"), in rule id order, for the page to show beside the date. `endpoint` keeps only the
 * wordings of that end (a birth or a death); `null` keeps every one of the event's.
 */
export function dateWordingsOf(
  rules: readonly ReleasedDateRule[],
  eventId: string,
  endpoint: Endpoint | null,
): string[] {
  return dateRulesOf(rules, eventId, endpoint).flatMap((rule) => {
    const { note } = dateDefinitionSchema.parse(rule.definition);
    return note === undefined ? [] : [note];
  });
}
