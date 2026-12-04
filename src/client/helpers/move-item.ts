/**
 * The list with the item at `from` moved to place `to` (the others keep their order). An index
 * outside the list, or no move at all, answers the same list.
 */
export function moveItem<T>(items: readonly T[], from: number, to: number): readonly T[] {
  const moved = items[from];
  if (moved === undefined || to < 0 || to >= items.length || to === from) {
    return items;
  }
  const rest = items.filter((_, index) => index !== from);
  return [...rest.slice(0, to), moved, ...rest.slice(to)];
}
