import 'server-only';

import type { PublishedRelease } from '@/server/repo/public-release';
import { readingOrder } from '@/shared/model';
import type { OrderComparison } from '@/shared/model';

import type { PublicDeps } from './deps';
import { getContents } from './entities';
import { getOrder } from './order';
import { orderAnswerText } from './order-words';

/**
 * The event against the ones just before and after it in the time order of an entity's events
 * (W8: "Compare Badr with…"). Each answer is what the engine entails from the release's stored
 * graphs, worded in plain language, and an answer the rules do not decide says so. An event the
 * entity's time order does not list has none.
 */
export async function getComparisons(
  deps: PublicDeps,
  release: PublishedRelease,
  entityId: string,
  event: { readonly id: string; readonly title: string },
): Promise<OrderComparison[]> {
  const steps = readingOrder(
    await getContents(deps, release, entityId, { order: 'time', path: undefined }),
  );
  const index = steps.findIndex((step) => step.id === event.id);
  const neighbours = [steps[index - 1], steps[index + 1]].flatMap((step) =>
    index < 0 || step === undefined ? [] : [step],
  );
  return Promise.all(
    neighbours.map(async (other) => {
      const { answer } = await getOrder(deps, release, `${event.id}.start`, `${other.id}.start`);
      return {
        id: other.id,
        title: other.title,
        answer,
        words: orderAnswerText(answer, { event: event.title, other: other.title }),
      };
    }),
  );
}
