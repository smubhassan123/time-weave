import { useEffect } from 'react';
import type { RefObject } from 'react';

/**
 * Makes the links inside `ref`'s element lead nowhere: a preview shows text whose links open
 * pages that are not published yet. Pass `key` when the element it is attached to can be
 * replaced by another while the component stays mounted.
 */
export function useInertLinks(ref: RefObject<HTMLElement | null>, key?: unknown): void {
  useEffect(() => {
    const element = ref.current;
    if (element === null) {
      return undefined;
    }
    const stop = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a') !== null) {
        event.preventDefault();
      }
    };
    element.addEventListener('click', stop);
    return () => {
      element.removeEventListener('click', stop);
    };
  }, [ref, key]);
}
