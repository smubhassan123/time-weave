'use client';

import { useCallback, useState } from 'react';

import type { ReleasePin, WorkspaceEdit } from '@/shared/model';

import { changesContent } from './readiness-state';

/**
 * An editor's view of the live release's hold on its item (M83): the pin it was loaded with,
 * and `saved(edit)` to call after each save, which marks a published item as changed once an edit
 * has written more than its readiness.
 */
export function useReleasePin(initial: ReleasePin | null) {
  const [pin, setPin] = useState(initial);
  const saved = useCallback((edit: WorkspaceEdit) => {
    if (changesContent(edit)) {
      setPin((current) =>
        current === null || current.changed ? current : { ...current, changed: true },
      );
    }
  }, []);
  return [pin, saved] as const;
}
