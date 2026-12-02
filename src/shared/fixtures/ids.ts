/**
 * A valid uuid for fixture data, easy to read: `fixtureIds(3)(7)` ends in 3007. Every fixture
 * takes its own block (0 to 999 per block), so ids never repeat across fixtures. A test checks.
 * The model's own test helper lives in a `testing/` folder that fixtures may not import.
 */
export function fixtureIds(block: number): (n: number) => string {
  return (n) => `f1f1f1f1-0000-4000-8000-${String(block * 1000 + n).padStart(12, '0')}`;
}
