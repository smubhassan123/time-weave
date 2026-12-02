import 'server-only';

import { AppError } from '@/server/http';
import type { PublishedRelease } from '@/server/repo/public-release';
import type { OrderResponse } from '@/shared/model';
import { pointId } from '@/shared/timing';

import type { PublicDeps } from './deps';
import { loadQueries } from './stored-graph';

type Endpoint = 'start' | 'end';

function parseRef(ref: string): { eventId: string; endpoint: Endpoint } {
  const [eventId = '', endpoint = ''] = ref.split('.');
  return { eventId, endpoint: endpoint === 'end' ? 'end' : 'start' };
}

/**
 * `GET /r/{release}/order?a=&b=` (plan 8.5, 9.4): what is known about the order of two endpoints,
 * as the engine entails it from the release's stored graphs. Two events of one component are
 * compared by the rules between them; two events of different components only by their
 * calendar windows. An answer the rules do not decide is `unknown`.
 */
export async function getOrder(
  deps: PublicDeps,
  release: PublishedRelease,
  a: string,
  b: string,
): Promise<OrderResponse> {
  const refs = [parseRef(a), parseRef(b)];
  const resolved = await deps.repos.timing.resolved(
    release,
    refs.map((ref) => ref.eventId),
  );
  const components = refs.map(
    (ref) => resolved.find((event) => event.eventId === ref.eventId)?.componentResultId,
  );
  const known = components.filter((id) => id !== undefined);
  if (known.length !== components.length) {
    throw new AppError('not_found', 'An event of the question is not in this release.');
  }
  const [first, second] = refs.map((ref) => pointId(ref.eventId, ref.endpoint));
  const stored = await loadQueries(deps, release, known);
  if (
    first === undefined ||
    second === undefined ||
    !stored.hasPoint(first) ||
    !stored.hasPoint(second)
  ) {
    throw new AppError('unprocessable', 'An ongoing life has no end to compare.');
  }
  return { release: release.number, a, b, answer: stored.queries.order(first, second) };
}
