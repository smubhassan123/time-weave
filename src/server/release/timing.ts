import 'server-only';

import { assertNever } from '@/shared/helpers';
import { eventKindSchema } from '@/shared/model';
import { explainConflict } from '@/shared/timing';
import type {
  CompileInput,
  CompileIssue,
  CompileOutput,
  InconsistentGroupResult,
} from '@/shared/timing';

import type { Manifest } from './manifest';
import type { Contradiction, ItemRef, RuleReference, ValidationProblem } from './types';

/**
 * Plan 7.5 step 4: what the timing engine reads, from the manifest. The compiler adds the
 * built-in rules (momentary equality, duration positivity, role-implied rules, elapsed-year
 * envelopes) and groups the events. A rule's id here is the id of its identity row, not of one
 * revision, so a result never depends on which revision of a rule produced the same bounds.
 */
export function compileInput(manifest: Manifest): CompileInput {
  return {
    events: manifest.events.map(({ row, version }) => ({
      id: row.id,
      kind: eventKindSchema.parse(version.kind),
    })),
    entities: manifest.entities.map(({ row, version }) => ({
      id: row.id,
      lifespanEventId: row.lifespan_event_id,
      isOngoing: version.is_ongoing,
    })),
    roles: manifest.roles,
    participations: manifest.participations.map(({ row, version }) => ({
      id: row.id,
      entityId: row.entity_id,
      eventId: row.event_id,
      roleKey: row.role_key,
      impliedRulesEnabled: version.implied_rules_enabled,
    })),
    rules: manifest.rules.map(({ row, rule }) => ({ id: row.id, rule })),
  };
}

/** What the compiler could not use, as problems of the item it came from. */
export function compileProblems(manifest: Manifest, compiled: CompileOutput): ValidationProblem[] {
  const { references } = manifest;
  const rules = new Set(manifest.rules.map(({ row }) => row.id));
  const participations = new Set(manifest.participations.map(({ row }) => row.id));

  const itemOf = (sourceId: string): ItemRef => {
    if (rules.has(sourceId)) {
      return { type: 'timing_rule', id: sourceId };
    }
    return participations.has(sourceId)
      ? { type: 'participation', id: sourceId }
      : { type: 'entity', id: sourceId };
  };

  const describe = (issue: CompileIssue): string => {
    switch (issue.code) {
      case 'unknown_event':
        return `refers to ${references.label('event', issue.eventId)}, which is not in the release`;
      case 'missing_endpoint':
        return `uses the ${issue.endpoint} of ${references.label('event', issue.eventId)}, which has none (an ongoing lifespan never ends)`;
      case 'occurrence_window_on_duration':
        return `gives an occurrence window to ${references.label('event', issue.eventId)}, which lasts a while (date its start or end, or give it a duration)`;
      case 'unknown_role':
        return `has the role "${issue.roleKey}", which does not exist`;
      case 'unknown_entity':
        return `belongs to ${references.label('entity', issue.entityId)}, which is not in the release`;
      case 'envelope_out_of_range':
        return `cannot be turned into bounds: ${issue.message}`;
      default:
        return assertNever(issue);
    }
  };

  return compiled.issues.map((issue) => {
    const item = itemOf(issue.sourceId);
    return {
      code: 'compile',
      item,
      refers: null,
      message: `${references.subject(item.type, item.id)} ${describe(issue)}`,
    };
  });
}

/**
 * The conflict of an inconsistent group (plan 7.5 step 5, 8.6): an actual incompatible chain,
 * and the rules in it as the revisions this build read (a built-in rule has no revision).
 */
export function contradictionOf(
  manifest: Manifest,
  compiled: CompileOutput,
  conflict: InconsistentGroupResult,
): Contradiction {
  const revisions = new Map(manifest.rules.map(({ row, version }) => [row.id, version.revision]));
  const rules: RuleReference[] = conflict.conflictRuleIds.map((id) => ({
    id,
    revision: revisions.get(id) ?? null,
  }));
  const group = compiled.groups.find((candidate) => candidate.id === conflict.groupId);
  const eventIds = group?.eventIds ?? [];
  const names = eventIds
    .slice(0, 3)
    .map((id) => manifest.references.label('event', id))
    .join(', ');
  return {
    groupId: conflict.groupId,
    eventIds: [...eventIds],
    rules,
    chain: explainConflict(compiled, conflict),
    message: `The timing rules around ${names}${eventIds.length > 3 ? ' and others' : ''} cannot all hold together`,
  };
}
