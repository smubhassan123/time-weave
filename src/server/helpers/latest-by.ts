import 'server-only';

/**
 * Keeps, for each key, the item with the highest `revision`. The result keeps the order in
 * which each key first appeared. Items with the same key and revision keep the first one.
 */
export function latestBy<T extends { readonly revision: number }>(
  items: readonly T[],
  keyOf: (item: T) => string,
): T[] {
  const best = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    const held = best.get(key);
    if (held === undefined || item.revision > held.revision) {
      best.set(key, item);
    }
  }
  return [...best.values()];
}
