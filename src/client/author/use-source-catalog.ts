'use client';

import { useCallback, useMemo, useState } from 'react';

import type { SourceOption, WorkspaceEdit } from '@/shared/model';

import { sourcesWritten, withNewSources } from './source-citations';
import type { NewSource, SourceCatalog } from './source-citations';

const optionOf = ({ id, title }: NewSource): SourceOption => ({ id, title });

/**
 * The sources a page's cite controls offer: those of the workspace, then those made on this page
 * with "+ New source". A new source is written by the edit that cites it (`withNew`), and is a
 * saved one from `saved` on, so a later edit does not write it again.
 */
export function useSourceCatalog(workspace: readonly SourceOption[]) {
  const [fresh, setFresh] = useState<readonly NewSource[]>([]);
  const [written, setWritten] = useState<readonly SourceOption[]>([]);

  const add = useCallback((source: NewSource) => {
    setFresh((current) => [...current, source]);
  }, []);
  const catalog = useMemo<SourceCatalog>(
    () => ({ sources: [...workspace, ...written, ...fresh.map(optionOf)], add }),
    [workspace, written, fresh, add],
  );

  /** The edit, with the new sources it cites written first. */
  const withNew = useCallback((edit: WorkspaceEdit) => withNewSources(edit, fresh), [fresh]);

  /** Marks the sources an edit wrote as saved. */
  const saved = useCallback(
    (edit: WorkspaceEdit) => {
      const ids = new Set(sourcesWritten(edit));
      setWritten((current) => [...current, ...fresh.filter((s) => ids.has(s.id)).map(optionOf)]);
      setFresh((current) => current.filter((source) => !ids.has(source.id)));
    },
    [fresh],
  );

  return { catalog, withNew, saved } as const;
}
