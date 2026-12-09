'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { RichTextField, RichTextValue } from '@/shared/editor';
import { workingCopyRequestSchema } from '@/shared/model';
import type { WorkingCopyRequest } from '@/shared/model';

import { createAutosaver } from './autosave';
import type { Autosaver } from './autosave';
import { browserStore, clearLocalCopy, writeLocalCopy } from './local-copy';
import type { WorkingCopyTarget } from './local-copy';

/** How a field's working copy stands: nothing to keep, being kept, kept, or not kept. */
export type KeepState = 'idle' | 'keeping' | 'kept' | 'failed';

/** Written this long after the last change, and at least this often while typing goes on. */
export const AUTOSAVE_PAUSE_MS = 3000;
export const AUTOSAVE_MAX_WAIT_MS = 10_000;

type Value = RichTextValue<RichTextField>;

/** The request for a text, checked against the field's schema. */
function requestOf(target: WorkingCopyTarget, value: Value): WorkingCopyRequest | null {
  const request = workingCopyRequestSchema.safeParse({
    targetType: target.targetType,
    targetId: target.targetId,
    field: target.field,
    baseRevision: target.baseRevision,
    value,
  });
  return request.success ? request.data : null;
}

/**
 * Keeps a field's text as a working copy (plan 7.9): after a pause in typing, in the browser
 * and on the server, and when the page is hidden or the editor closes. It never writes a
 * version. `change` is called with every new text; `discard` is for when a version has been
 * written, so the copy is no longer needed; `drop` is for when the author throws the text away
 * unsaved (M83), so the server's copy goes too. `target` is `null` where the record does not exist
 * yet, and nothing is kept then.
 */
export function useWorkingCopy(target: WorkingCopyTarget | null) {
  const [, save] = useApiAction(authorApi.saveWorkingCopy);
  const [, forget] = useApiAction(authorApi.dropWorkingCopy);
  const [state, setState] = useState<KeepState>('idle');
  const autosaver = useRef<Autosaver<Value> | null>(null);

  const targetType = target?.targetType;
  const targetId = target?.targetId;
  const field = target?.field;
  const baseRevision = target?.baseRevision ?? null;

  useEffect(() => {
    if (targetType === undefined || targetId === undefined || field === undefined) {
      return undefined;
    }
    const current: WorkingCopyTarget = { targetType, targetId, field, baseRevision };
    const saver = createAutosaver<Value>({
      pauseMs: AUTOSAVE_PAUSE_MS,
      maxWaitMs: AUTOSAVE_MAX_WAIT_MS,
      write: async (value) => {
        const request = requestOf(current, value);
        if (request === null) {
          return;
        }
        // The browser's copy first: it survives a lost connection and a closing tab.
        writeLocalCopy(browserStore(), current, { value, synced: false });
        setState('keeping');
        const result = await save(request);
        if (result.ok) {
          writeLocalCopy(browserStore(), current, { value, synced: true });
        }
        setState(result.ok ? 'kept' : 'failed');
      },
    });
    autosaver.current = saver;
    const flush = () => void saver.flush();
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      void saver.flush();
      autosaver.current = null;
    };
  }, [targetType, targetId, field, baseRevision, save]);

  const change = useCallback((value: Value) => {
    autosaver.current?.change(value);
  }, []);

  const discard = useCallback(() => {
    autosaver.current?.cancel();
    if (targetType !== undefined && targetId !== undefined && field !== undefined) {
      clearLocalCopy(browserStore(), { targetType, targetId, field, baseRevision });
    }
    setState('idle');
  }, [targetType, targetId, field, baseRevision]);

  const drop = useCallback(() => {
    discard();
    if (targetType !== undefined && targetId !== undefined && field !== undefined) {
      void forget({ targetType, targetId, field });
    }
  }, [discard, forget, targetType, targetId, field]);

  return { state, change, discard, drop } as const;
}
