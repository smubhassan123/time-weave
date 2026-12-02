/** Orders two strings by UTF-16 code unit: stable and the same in every runtime and locale. */
export function compareText(a: string, b: string): -1 | 0 | 1 {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
