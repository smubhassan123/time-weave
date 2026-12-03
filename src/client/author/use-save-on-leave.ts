'use client';

import { useEffect, useRef } from 'react';

import { authorApi } from '@/client/api/author-api';
import type { WorkspaceEdit } from '@/shared/model';

/**
 * Writes a version when the author leaves the editor with changes that were never saved (plan
 * 7.9, "Saving and undo"): when the page is closed or hidden, and when the editor goes away
 * (a link, the back button). `pending` answers with the edit that saves what is unsaved, or
 * `null` when there is nothing to save; it is asked at that moment, so it sees the latest text.
 * The request outlives the page (`keepalive`), and the same edit is never written twice.
 */
export function useSaveOnLeave(pending: () => WorkspaceEdit | null): void {
  const latest = useRef(pending);
  useEffect(() => {
    latest.current = pending;
  });

  useEffect(() => {
    let written: string | null = null;
    const write = () => {
      const edit = latest.current();
      if (edit === null) {
        return;
      }
      const key = JSON.stringify(edit);
      if (key !== written) {
        written = key;
        void authorApi.saveEdit(edit, { keepalive: true });
      }
    };
    window.addEventListener('pagehide', write);
    return () => {
      window.removeEventListener('pagehide', write);
      write();
    };
  }, []);
}
