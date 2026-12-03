'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { publicApi } from '@/client/api/public-api';
import { currentSettings } from '@/client/reader/current-settings';
import { crossSectionAtText } from '@/shared/model';
import type { CrossSectionAt, CrossSectionResponse } from '@/shared/model';

/** What the weave has of the lives at a moment: the answer, or why it has none yet. */
export type CrossSectionState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly retry: () => void }
  | { readonly status: 'ready'; readonly data: CrossSectionResponse };

/**
 * The lives at a moment (plan 9.3), asked of the cross-section route in the reader's year type.
 * Each answer is kept while the weave is open, so coming back to a moment is instant. `at` is
 * `null` while there is nothing to ask. A caller whose moment changes every frame passes a
 * settled one (see `useDebounced`), so a scroll asks once where it stops.
 */
export function useCrossSection(
  release: number,
  lives: readonly string[],
  at: CrossSectionAt | null,
): CrossSectionState {
  // The reader's settings are in the browser only: nothing is asked until they are read.
  const ages = useSyncExternalStore(
    () => () => undefined,
    () => currentSettings().ages,
    () => null,
  );
  const [answers, setAnswers] = useState<ReadonlyMap<string, CrossSectionResponse>>(new Map());
  // A moment that could not be read is not asked again until the reader retries.
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());

  const list = lives.join(',');
  const text = at === null ? null : crossSectionAtText(at);
  const key = text === null || ages === null ? null : `${list}|${text}|${ages}`;

  useEffect(() => {
    if (key === null || text === null || ages === null || answers.has(key) || failed.has(key)) {
      return;
    }
    let current = true;
    void publicApi.crossSection(release, list.split(','), text, ages).then((result) => {
      if (!current) {
        return;
      }
      if (result.ok) {
        setAnswers((kept) => new Map(kept).set(key, result.data));
      } else {
        setFailed((kept) => new Set(kept).add(key));
      }
    });
    return () => {
      current = false;
    };
  }, [release, list, text, ages, key, answers, failed]);

  const retry = useCallback(() => {
    setFailed(new Set());
  }, []);

  if (key === null) {
    return { status: 'idle' };
  }
  const data = answers.get(key);
  if (data !== undefined) {
    return { status: 'ready', data };
  }
  return failed.has(key) ? { status: 'failed', retry } : { status: 'loading' };
}
