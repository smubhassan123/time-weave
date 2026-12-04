'use client';

import { useEffect } from 'react';

import { arrowTarget } from '@/client/reader/search-keys';

/**
 * The keys of the search page (W11): ↑ and ↓ move between the text field and the results, and
 * Esc empties the field. They are shortcuts: Enter and Tab are the browser's own, so Enter opens
 * the result in focus and Tab reaches its second action. It draws nothing.
 */
export function SearchKeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const field = document.querySelector<HTMLInputElement>('input[data-search-field]');
      const rows = [...document.querySelectorAll<HTMLElement>('[data-search-row]')];
      if (field === null) {
        return;
      }
      if (event.key === 'Escape') {
        field.value = '';
        field.focus();
        return;
      }
      const row =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('[data-search-row]')
          : null;
      const current = event.target === field ? -1 : row === null ? null : rows.indexOf(row);
      const target = current === null ? null : arrowTarget(event.key, current, rows.length);
      if (target === null) {
        return;
      }
      event.preventDefault();
      if (target === -1) {
        field.focus();
      } else {
        rows[target]?.querySelector<HTMLElement>('a[data-search-first]')?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  return null;
}
