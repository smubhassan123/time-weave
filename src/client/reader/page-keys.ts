/** Turning the page of a life: the keys, and the swipe that is only a shortcut for the buttons. */
export type PageAction = 'previous' | 'next';

interface KeyPress {
  readonly key: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Whether a key press landed where the arrows belong to the reader, as in a text field. */
export function isTypingTarget(target: unknown): boolean {
  if (typeof target !== 'object' || target === null) {
    return false;
  }
  const tag = 'tagName' in target && typeof target.tagName === 'string' ? target.tagName : '';
  return (
    TYPING_TAGS.has(tag.toUpperCase()) ||
    ('isContentEditable' in target && target.isContentEditable === true)
  );
}

/**
 * What a key press does: ← is the previous event and → the next, as the tip on the page says
 * (left to right in every language). A press with a modifier belongs to the browser, and one in
 * a text field to the field.
 */
export function pageKeyAction(press: KeyPress, typing: boolean): PageAction | null {
  if (typing || press.altKey || press.ctrlKey || press.metaKey || press.shiftKey) {
    return null;
  }
  switch (press.key) {
    case 'ArrowLeft':
      return 'previous';
    case 'ArrowRight':
      return 'next';
    default:
      return null;
  }
}

/** How far a finger must travel across the screen to count as a swipe. */
export const SWIPE_DISTANCE = 60;

/**
 * A swipe left turns to the next event and a swipe right to the previous one. A short or mostly
 * vertical movement is a scroll or a tap and does nothing.
 */
export function swipeAction(dx: number, dy: number): PageAction | null {
  if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < 2 * Math.abs(dy)) {
    return null;
  }
  return dx < 0 ? 'next' : 'previous';
}
