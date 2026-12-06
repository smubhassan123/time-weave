'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { CheckResponse } from '@/shared/model';

interface AuthorCheck {
  /** The latest check, or `null` until one has answered. */
  readonly check: CheckResponse | null;
  /** True when the first check could not be read. */
  readonly unavailable: boolean;
  /** Passes on a check a page or an edit answered with, so the header shows it without asking again. */
  readonly report: (check: CheckResponse) => void;
}

const AuthorCheckContext = createContext<AuthorCheck | null>(null);

/**
 * The workspace check, shared by the header and the pages (plan 7.2). A page that already has
 * one (the workspace screen computes it) or an edit that answers with one reports it. The check
 * is asked for once, when the author opens the workspace, only if no page reported one by then:
 * a check reads the whole workspace, so it is never made twice for one page.
 */
export function AuthorCheckProvider({ children }: { children: ReactNode }) {
  const [loaded, load] = useApiAction(authorApi.check);
  const [reported, setReported] = useState<CheckResponse | null>(null);
  const supplied = useRef(false);
  const report = useCallback((check: CheckResponse) => {
    supplied.current = true;
    setReported(check);
  }, []);

  // Effects run child first, so a page that reports its check as it mounts is heard by now.
  useEffect(() => {
    if (!supplied.current) {
      void load();
    }
  }, [load]);

  const fromLoad = loaded.status === 'done' && loaded.result.ok ? loaded.result.data : null;
  const value: AuthorCheck = {
    check: reported ?? fromLoad,
    unavailable: loaded.status === 'done' && !loaded.result.ok && reported === null,
    report,
  };
  return <AuthorCheckContext.Provider value={value}>{children}</AuthorCheckContext.Provider>;
}

export function useAuthorCheck(): AuthorCheck {
  const value = useContext(AuthorCheckContext);
  if (value === null) {
    throw new Error('useAuthorCheck needs the AuthorCheckProvider of the author shell');
  }
  return value;
}
