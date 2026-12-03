/** The rows grouped by role, in the order each role first appears (the author's order). */
export function groupByRole<T extends { readonly role: string }>(
  items: readonly T[],
): { readonly role: string; readonly items: readonly T[] }[] {
  const groups: { role: string; items: T[] }[] = [];
  for (const item of items) {
    const group = groups.find((candidate) => candidate.role === item.role);
    if (group === undefined) {
      groups.push({ role: item.role, items: [item] });
    } else {
      group.items.push(item);
    }
  }
  return groups;
}
