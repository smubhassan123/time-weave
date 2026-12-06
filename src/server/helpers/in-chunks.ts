import 'server-only';

/**
 * How many plain ids go in one `in.(...)` filter. The filter travels in the URL: 150 uuids come
 * to about 5.6 KB (36 characters and a comma each), which stays well under the 16 KB the
 * gateways in front of PostgREST accept.
 */
export const IDS_PER_REQUEST = 150;

/**
 * How many entries go in one `or(and(...),...)` filter, which spells out two or three columns
 * for each entry (up to about 110 bytes with the escaping), so a chunk of 50 keeps the URL under
 * 6 KB.
 */
export const FILTERS_PER_REQUEST = 50;

/** How many chunks are asked for at once, so a long list cannot flood the database. */
const IN_FLIGHT = 4;

/**
 * Runs `read` over `items` a chunk at a time and joins the answers in the order of the chunks.
 * A filter like `in (...)` travels in the URL, which has a size limit, so a long list of ids must
 * not go in one request. Up to `IN_FLIGHT` chunks are read at once, so `read` must only read.
 */
export async function inChunks<T, R>(
  items: readonly T[],
  read: (chunk: T[]) => Promise<R[]>,
  size = IDS_PER_REQUEST,
): Promise<R[]> {
  const chunks: T[][] = [];
  for (let from = 0; from < items.length; from += size) {
    chunks.push(items.slice(from, from + size));
  }
  const found: R[] = [];
  for (let from = 0; from < chunks.length; from += IN_FLIGHT) {
    const answers = await Promise.all(chunks.slice(from, from + IN_FLIGHT).map(read));
    found.push(...answers.flat());
  }
  return found;
}
