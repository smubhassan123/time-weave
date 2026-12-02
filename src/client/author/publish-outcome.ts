import { assertNever, fillTemplate, plural } from '@/shared/helpers';
import type { PublishResponse } from '@/shared/model';
import { strings } from '@/shared/strings';

const text = strings.author.shell.publish;

/** What the author reads after a publish request ended in an answer (plan 7.5). */
export function describePublish(response: PublishResponse): string {
  switch (response.status) {
    case 'published':
      return response.warnings.length === 0
        ? fillTemplate(text.published, { number: response.number })
        : plural(response.warnings.length, {
            one: fillTemplate(text.publishedWithWarnings.one, { number: response.number }),
            other: fillTemplate(text.publishedWithWarnings.other, { number: response.number }),
          });
    case 'blocked':
      return response.reason === 'validation'
        ? plural(response.problems.length, text.blockedByProblems)
        : plural(response.problems.length, text.blockedByContradictions);
    case 'failed':
      return fillTemplate(text.failed, { message: response.message });
    default:
      return assertNever(response);
  }
}
