import 'server-only';

/**
 * Runs `read` over `items` a chunk at a time and joins the answers. A filter like `in (...)`
 * travels in the URL, which has a size limit, so a long list of ids must not go in one request.
 */
export async function inChunks<T, R>(
  items: readonly T[],
  read: (chunk: T[]) => Promise<R[]>,
  size = 50,
): Promise<R[]> {
  const found: R[] = [];
  for (let from = 0; from < items.length; from += size) {
    found.push(...(await read(items.slice(from, from + size))));
  }
  return found;
}
