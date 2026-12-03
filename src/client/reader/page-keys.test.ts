import { describe, expect, it } from 'vitest';

import { SWIPE_DISTANCE, isTypingTarget, pageKeyAction, swipeAction } from './page-keys';

const press = (key: string, modifiers: Partial<Record<string, boolean>> = {}) => ({
  key,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...modifiers,
});

describe('the arrow keys', () => {
  it('turn to the previous and the next event', () => {
    expect(pageKeyAction(press('ArrowLeft'), false)).toBe('previous');
    expect(pageKeyAction(press('ArrowRight'), false)).toBe('next');
  });

  it('do nothing for other keys', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'a', 'PageDown']) {
      expect(pageKeyAction(press(key), false)).toBeNull();
    }
  });

  it('belong to the browser with a modifier, as in Alt+← for back', () => {
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
      expect(pageKeyAction(press('ArrowLeft', { [modifier]: true }), false)).toBeNull();
    }
  });

  it('belong to a text field while the reader types in it', () => {
    expect(pageKeyAction(press('ArrowRight'), true)).toBeNull();
    expect(isTypingTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'textarea' })).toBe(true);
    expect(isTypingTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isTypingTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(isTypingTarget({ tagName: 'BUTTON', isContentEditable: false })).toBe(false);
    expect(isTypingTarget({ tagName: 'BODY' })).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('a swipe', () => {
  it('turns the page the way the finger moves: left for the next event, right for the previous', () => {
    expect(swipeAction(-SWIPE_DISTANCE, 0)).toBe('next');
    expect(swipeAction(SWIPE_DISTANCE + 40, 10)).toBe('previous');
  });

  it('is ignored when it is short or mostly vertical, as a scroll is', () => {
    expect(swipeAction(-(SWIPE_DISTANCE - 1), 0)).toBeNull();
    expect(swipeAction(-100, 80)).toBeNull();
    expect(swipeAction(0, 200)).toBeNull();
  });
});
