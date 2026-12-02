/**
 * The option a radio group moves to for an arrow, Home, or End key (WAI-ARIA radio group
 * pattern), wrapping at both ends. Returns null for any other key.
 */
export function rovingIndex(key: string, current: number, count: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowLeft':
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
