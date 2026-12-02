import { assertNever, plural } from '@/shared/helpers';
import type { CheckResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.shell.check;

/** How sure the author can be that a release would go through. */
export type CheckTone = 'ok' | 'warning' | 'unknown';

export interface CheckSummary {
  readonly tone: CheckTone;
  readonly text: string;
}

/** The header's one phrase for the workspace check (plan 7.2): consistent, or what is wrong. */
export function summarizeCheck(check: CheckResponse): CheckSummary {
  switch (check.status) {
    case 'consistent':
      return { tone: 'ok', text: text.consistent };
    case 'contradiction':
      return { tone: 'warning', text: plural(check.contradictions.length, text.contradictions) };
    case 'invalid':
      return { tone: 'warning', text: plural(check.problems.length, text.problems) };
    default:
      return assertNever(check.status);
  }
}
