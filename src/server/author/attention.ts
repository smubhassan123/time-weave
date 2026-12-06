import 'server-only';

import type { Manifest } from '@/server/release';
import { containsHonorific } from '@/shared/conventions';
import { findPossibleMentions } from '@/shared/editor';
import type { MentionIndex, MentionTarget } from '@/shared/editor';
import { assertNever, fillTemplate, plural } from '@/shared/helpers';
import { attentionKindSchema } from '@/shared/model';
import type {
  AttentionItem,
  AttentionKind,
  CheckResponse,
  ItemRef,
  RuleReference,
  ValidationProblem,
  WorkspaceTarget,
} from '@/shared/model';
import { strings } from '@/shared/strings';
import { parseBuiltinRuleId } from '@/shared/timing';

const text = strings.author.workspace.attention;

/** What the attention list is made from: the check, the manifest it was made from, and the people's names. */
export interface AttentionInput {
  readonly check: CheckResponse;
  readonly manifest: Manifest;
  /** The id of each entity's lifespan event, to the entity: that event is edited on the entity's page. */
  readonly lifespanOwners: ReadonlyMap<string, string>;
  /** Every name of every person, polity, and group (any state), for plain names that read as mentions. */
  readonly people: MentionIndex<MentionTarget>;
}

/** The most names a quiet row quotes. */
const MAX_NAMES = 3;

/** `[[Name]]` left in stored text by an import that found no single person for it. */
const UNRESOLVED = /\[\[([^\]]+)\]\]/gu;

function names(found: readonly string[]): string {
  return [...new Set(found)].slice(0, MAX_NAMES).join('”, “');
}

/**
 * "Needs attention before publishing" (W13; plan 7.2, 7.4, 7.9, 7.10): everything the check
 * found, as rows each linked to where it is fixed, then the quiet findings that never block.
 * It reads only what the plan already has, so it never disagrees with a publish. When the check
 * is `invalid` the engine did not run, so no clash is known and none is listed.
 */
export function attentionList(input: AttentionInput): AttentionItem[] {
  const { check, manifest, lifespanOwners, people } = input;
  const { references } = manifest;

  const eventOfRule = new Map(manifest.rules.map(({ row, rule }) => [row.id, rule.eventA.eventId]));
  const partOf = new Map(
    manifest.participations.map(({ row }) => [
      row.id,
      { eventId: row.event_id, entityId: row.entity_id },
    ]),
  );
  const rules = new Map(manifest.rules.map((entry) => [entry.row.id, entry]));
  const pathTitles = new Map(
    manifest.readingPaths.map(({ row, version }) => [row.id, version.title]),
  );
  const comparisonTitles = new Map(
    manifest.comparisons.map(({ row, version }) => [row.id, version.title]),
  );
  const passageLabels = new Map(manifest.passages.map(({ row, label }) => [row.id, label]));

  const eventTarget = (id: string): WorkspaceTarget => {
    const owner = lifespanOwners.get(id);
    return owner === undefined ? { type: 'event', id } : { type: 'entity', id: owner };
  };
  const eventName = (id: string): string => references.name('event', id) ?? id;
  const entityName = (id: string): string => references.name('entity', id) ?? id;

  const targetOf = (
    ref: ItemRef | { readonly type: 'asset'; readonly id: string },
  ): WorkspaceTarget | null => {
    switch (ref.type) {
      case 'entity':
        return { type: 'entity', id: ref.id };
      case 'event':
        return eventTarget(ref.id);
      case 'participation': {
        const part = partOf.get(ref.id);
        return part === undefined ? null : eventTarget(part.eventId);
      }
      case 'timing_rule': {
        const eventId = eventOfRule.get(ref.id);
        return eventId === undefined ? null : eventTarget(eventId);
      }
      case 'reading_path':
        return { type: 'reading_path', id: ref.id };
      case 'source':
        return { type: 'source', id: ref.id };
      case 'featured_comparison':
        return { type: 'featured_comparison', id: ref.id };
      case 'passage':
        return { type: 'passage', id: ref.id };
      case 'place':
      case 'asset':
        return null;
      default:
        return assertNever(ref);
    }
  };

  const titleOf = (ref: ItemRef): string => {
    switch (ref.type) {
      case 'entity':
        return entityName(ref.id);
      case 'event':
        return eventName(ref.id);
      case 'participation': {
        const part = partOf.get(ref.id);
        return part === undefined
          ? ref.id
          : `${entityName(part.entityId)} · ${eventName(part.eventId)}`;
      }
      case 'timing_rule': {
        const eventId = eventOfRule.get(ref.id);
        return eventId === undefined ? ref.id : eventName(eventId);
      }
      case 'reading_path':
        return pathTitles.get(ref.id) ?? ref.id;
      case 'source':
        return references.name('source', ref.id) ?? ref.id;
      case 'place':
        return references.name('place', ref.id) ?? ref.id;
      case 'featured_comparison':
        return comparisonTitles.get(ref.id) ?? ref.id;
      case 'passage':
        return passageLabels.get(ref.id) ?? ref.id;
      default:
        return assertNever(ref.type);
    }
  };

  /** One rule of a clash in plain words, linked to where it is edited. */
  const ruleWords = (reference: RuleReference): AttentionItem['rules'][number] => {
    const builtin = parseBuiltinRuleId(reference.id);
    if (builtin !== null) {
      const { kind, ownerId } = builtin;
      switch (kind) {
        case 'momentary':
          return {
            text: fillTemplate(text.clash.builtinMoment, { title: eventName(ownerId) }),
            target: eventTarget(ownerId),
          };
        case 'positive':
          return {
            text: fillTemplate(text.clash.builtinSpan, { title: eventName(ownerId) }),
            target: eventTarget(ownerId),
          };
        case 'envelope': {
          const eventId = eventOfRule.get(ownerId);
          return {
            text: fillTemplate(text.clash.builtinYears, {
              title: eventId === undefined ? ownerId : eventName(eventId),
            }),
            target: eventId === undefined ? null : eventTarget(eventId),
          };
        }
        case 'implied': {
          const part = partOf.get(ownerId);
          return part === undefined
            ? { text: text.clash.unknown, target: null }
            : {
                text: fillTemplate(text.clash.builtinRole, {
                  name: entityName(part.entityId),
                  title: eventName(part.eventId),
                }),
                target: eventTarget(part.eventId),
              };
        }
        default:
          return assertNever(kind);
      }
    }
    const entry = rules.get(reference.id);
    if (entry === undefined) {
      return { text: text.clash.unknown, target: null };
    }
    const { eventId } = entry.rule.eventA;
    const original = entry.rule.originalText?.trim() ?? '';
    return {
      text:
        original === ''
          ? fillTemplate(text.clash.ruleUnworded, {
              kind: entry.rule.kind.replaceAll('_', ' '),
              title: eventName(eventId),
            })
          : fillTemplate(text.clash.rule, { text: original, title: eventName(eventId) }),
      target: eventTarget(eventId),
    };
  };

  const textsReferring = (item: ItemRef, id: string): boolean =>
    manifest.texts.some(
      ({ owner, derived }) =>
        owner.type === item.type &&
        owner.id === item.id &&
        (derived.refs.entities.includes(id) || derived.refs.events.includes(id)),
    );

  const ofProblem = (problem: ValidationProblem): AttentionItem => {
    const { code, item, refers: referred, message } = problem;
    const kind = ((): AttentionKind => {
      switch (code) {
        case 'draft':
          return referred !== null &&
            item.type !== 'timing_rule' &&
            textsReferring(item, referred.id)
            ? 'draft_mention'
            : 'draft_link';
        case 'image_incomplete':
          return 'image';
        case 'archived':
        case 'missing':
        case 'lifespan_readiness':
        case 'asset_unavailable':
        case 'imagery_policy':
        case 'invalid_data':
        case 'compile':
          return 'problem';
        default:
          return assertNever(code);
      }
    })();
    // A draft is fixed where the draft is (mark it ready); any other problem, where it was found.
    const draft = kind === 'draft_link' || kind === 'draft_mention';
    return {
      kind,
      title:
        draft && referred !== null && referred.type !== 'asset'
          ? titleOf({ type: referred.type, id: referred.id })
          : titleOf(item),
      detail: message,
      target: draft && referred !== null ? targetOf(referred) : targetOf(item),
      rules: [],
    };
  };

  const clashes: AttentionItem[] = check.contradictions.map((clash) => {
    const [first] = clash.eventIds;
    return {
      kind: 'clash',
      title: first === undefined ? clash.message : eventName(first),
      detail: text.clash.detail,
      target: first === undefined ? null : eventTarget(first),
      rules: clash.rules.map(ruleWords),
    };
  });

  const pending: AttentionItem[] = check.pendingRuleIds.flatMap((id) => {
    const entry = rules.get(id);
    if (entry === undefined) {
      return [];
    }
    const { eventId } = entry.rule.eventA;
    const original = entry.rule.originalText?.trim() ?? '';
    return [
      {
        kind: 'pending' as const,
        title: eventName(eventId),
        detail:
          original === ''
            ? text.pending.noText
            : fillTemplate(text.pending.detail, { text: original }),
        target: eventTarget(eventId),
        rules: [],
      },
    ];
  });

  const quiet: AttentionItem[] = manifest.texts.flatMap(({ owner, where, blocks }) => {
    const row = (kind: AttentionKind, detail: string): AttentionItem => ({
      kind,
      title: fillTemplate(text.textOf, { where, title: titleOf(owner) }),
      detail,
      target: targetOf(owner),
      rules: [],
    });
    const plain = blocks.flatMap((block) =>
      findPossibleMentions(people, block).map(({ from, to }) => block.slice(from, to)),
    );
    const unresolved = blocks.flatMap((block) =>
      [...block.matchAll(UNRESOLVED)].flatMap((match) =>
        match[1] === undefined ? [] : [match[1]],
      ),
    );
    return [
      ...(plain.length === 0
        ? []
        : [
            row(
              'name_as_text',
              fillTemplate(plural(plain.length, text.quiet.nameAsText), { names: names(plain) }),
            ),
          ]),
      ...(blocks.some(containsHonorific) ? [row('honorific', text.quiet.honorific)] : []),
      ...(unresolved.length === 0
        ? []
        : [
            row(
              'unresolved',
              fillTemplate(plural(unresolved.length, text.quiet.unresolved), {
                names: names(unresolved),
              }),
            ),
          ]),
    ];
  });

  const rank = (item: AttentionItem): number => attentionKindSchema.options.indexOf(item.kind);
  // `sort` is stable, so rows of one kind keep the order the check found them in.
  return [...clashes, ...check.problems.map(ofProblem), ...pending, ...quiet].sort(
    (a, b) => rank(a) - rank(b),
  );
}
