/**
 * Where the arrow keys move on the search page (W11): between the text field and the results,
 * one result at a time. The field is position -1, and the first result is 0.
 */
export function arrowTarget(key: string, current: number, count: number): number | null {
  if (key === 'ArrowDown') {
    return count === 0 ? null : Math.min(current + 1, count - 1);
  }
  if (key === 'ArrowUp') {
    return current <= -1 ? null : current - 1;
  }
  return null;
}
