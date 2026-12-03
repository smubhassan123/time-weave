import { useEffect, useState } from 'react';

/**
 * `value`, once it has stayed the same for `delay` milliseconds: what follows a value that
 * changes every frame (a scroll position) without chasing it.
 */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);
  return settled;
}
