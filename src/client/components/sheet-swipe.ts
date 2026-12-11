import { shouldCloseSheet } from '@/client/helpers/swipe-close';

/** What a finger can take hold of to pull the sheet down: its handle and its header. */
export const GRIP = '[data-sheet-grip]';

/** A finger that has rested this long, in milliseconds, is not flicking when it lifts. */
const REST = 100;

/** Whether the target, or anything it sits in up to the body, is scrolled down from its top. */
function scrolledWithin(target: Element, body: HTMLElement): boolean {
  for (let element: Element | null = target; element !== null; element = element.parentElement) {
    if (element.scrollTop > 0) {
      return true;
    }
    if (element === body) {
      return false;
    }
  }
  return false;
}

/**
 * Lets a finger pull a bottom sheet down (M69): from its handle or header, or from its body when
 * whatever scrolls under the finger (the body, or a list inside it) is at its top. The sheet follows the finger; on letting go it closes if
 * `shouldCloseSheet` says so, and springs back if not. The page's own scrolling is left alone
 * until the sheet is the thing being moved. Returns the function that unbinds it.
 */
export function bindSheetSwipe(panel: HTMLDialogElement, body: HTMLElement | null): () => void {
  let start: { readonly y: number; readonly target: Element; readonly onGrip: boolean } | null =
    null;
  let last = { y: 0, at: 0 };
  let speed = 0;
  let distance = 0;

  const reset = () => {
    start = null;
    distance = 0;
    speed = 0;
    panel.style.transform = '';
    delete panel.dataset.dragging;
  };

  const onStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    const { target } = event;
    start = null;
    if (event.touches.length !== 1 || touch === undefined || !(target instanceof Element)) {
      return;
    }
    const onGrip = target.closest(GRIP) !== null;
    // A thumb that began on text further down scrolls it; it does not go on to pull the sheet.
    if (onGrip || (body?.contains(target) === true && !scrolledWithin(target, body))) {
      start = { y: touch.clientY, target, onGrip };
      last = { y: touch.clientY, at: event.timeStamp };
      speed = 0;
      distance = 0;
    }
  };

  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (start === null || touch === undefined) {
      return;
    }
    const pulled = touch.clientY - start.y;
    const atTop = start.onGrip || body === null || !scrolledWithin(start.target, body);
    if (!atTop || (pulled <= 0 && distance === 0)) {
      return;
    }
    // From here the sheet is what moves, not the page or the text inside it.
    event.preventDefault();
    distance = Math.max(pulled, 0);
    const lapse = event.timeStamp - last.at;
    if (lapse > 0) {
      speed = (touch.clientY - last.y) / lapse;
    }
    last = { y: touch.clientY, at: event.timeStamp };
    panel.dataset.dragging = 'true';
    panel.style.transform = `translateY(${String(distance)}px)`;
  };

  const onEnd = (event: TouchEvent) => {
    if (start === null) {
      return;
    }
    const closes =
      event.type === 'touchend' &&
      distance > 0 &&
      shouldCloseSheet({
        distance,
        height: panel.offsetHeight,
        speed: event.timeStamp - last.at > REST ? 0 : speed,
      });
    reset();
    if (closes) {
      panel.close();
    }
  };

  panel.addEventListener('touchstart', onStart, { passive: true });
  panel.addEventListener('touchmove', onMove, { passive: false });
  panel.addEventListener('touchend', onEnd);
  panel.addEventListener('touchcancel', onEnd);
  return () => {
    panel.removeEventListener('touchstart', onStart);
    panel.removeEventListener('touchmove', onMove);
    panel.removeEventListener('touchend', onEnd);
    panel.removeEventListener('touchcancel', onEnd);
    reset();
  };
}
