import { plural, fillTemplate } from '@/shared/helpers';
import type { CheckResponse, ChangeItem, WorkspaceEdit } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.workspace;

/** What stands between the author and a publish (plan 7.4, 7.5): problems and contradictions block, pending dates do not. */
export function publishBlockers(check: CheckResponse): number {
  return check.problems.length + check.contradictions.length;
}

/** The publish button's words: "Publish", or how many issues come first. */
export function publishButtonText(blockers: number): string {
  return blockers === 0 ? text.publish.button : plural(blockers, text.publish.fixFirst);
}

/** One line of the publish panel's full check: `ok` (✓), `blocked` (!), or `quiet` (–, never blocks). */
export interface CheckLine {
  readonly tone: 'ok' | 'blocked' | 'quiet';
  readonly text: string;
}

/**
 * The publish panel's check. `ready` is the number of ready changes and `removed` whether a
 * publish would also take an item out of the release; with neither, the ok line says there is
 * nothing new to publish.
 */
export function checkLines(check: CheckResponse, ready: number, removed: boolean): CheckLine[] {
  const nothingNew = ready === 0 && !removed;
  return [
    ...(publishBlockers(check) === 0
      ? [
          {
            tone: 'ok' as const,
            text: nothingNew
              ? text.publish.checks.nothingNew
              : plural(ready, text.publish.checks.ok),
          },
        ]
      : []),
    ...(check.contradictions.length === 0
      ? []
      : [
          {
            tone: 'blocked' as const,
            text: plural(check.contradictions.length, text.publish.checks.clashes),
          },
        ]),
    ...(check.problems.length === 0
      ? []
      : [
          {
            tone: 'blocked' as const,
            text: plural(check.problems.length, text.publish.checks.problems),
          },
        ]),
    ...(check.pendingRuleIds.length === 0
      ? []
      : [
          {
            tone: 'quiet' as const,
            text: plural(check.pendingRuleIds.length, text.publish.checks.pending),
          },
        ]),
  ];
}

/** The edit that marks one item ready or draft: the same operation the editors save (plan 7.4). */
export function readinessEdit(
  item: Pick<ChangeItem, 'type' | 'id' | 'title'>,
  readiness: ChangeItem['readiness'],
): WorkspaceEdit {
  return {
    summary: fillTemplate(text.changes.summaries[readiness], { title: item.title }),
    operations: [{ op: 'set_readiness', type: item.type, id: item.id, readiness }],
  };
}

/**
 * The edit that puts one published item back to what the live release shows (M83): the server
 * copies the release's revision of the item and its parts forward and sets it ready again.
 */
export function discardEdit(item: Pick<ChangeItem, 'type' | 'id' | 'title'>): WorkspaceEdit {
  return {
    summary: fillTemplate(strings.author.discard.summary, { title: item.title }),
    operations: [{ op: 'revert_to_release', type: item.type, id: item.id }],
  };
}
