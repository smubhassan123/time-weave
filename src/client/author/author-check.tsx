'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { authorApi } from '@/client/api/author-api';
import { useApiAction } from '@/client/api/use-api-action';
import type { CheckResponse } from '@/shared/model';

interface AuthorCheck {
  /** The latest check, or `null` until one has answered. */
  readonly check: CheckResponse | null;
  /** True when the first check could not be read. */
  readonly unavailable: boolean;
  /** Passes on the check an edit answered with, so the header shows it without asking again. */
  readonly report: (check: CheckResponse) => void;
}

const AuthorCheckContext = createContext<AuthorCheck | null>(null);

/**
 * The workspace check, shared by the header and the pages (plan 7.2). It is read once when the
 * author opens the workspace; every save answers with a newer one, which the editor reports.
 */
export function AuthorCheckProvider({ children }: { children: ReactNode }) {
  const [loaded, load] = useApiAction(authorApi.check);
  const [reported, setReported] = useState<CheckResponse | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  const fromLoad = loaded.status === 'done' && loaded.result.ok ? loaded.result.data : null;
  const value: AuthorCheck = {
    check: reported ?? fromLoad,
    unavailable: loaded.status === 'done' && !loaded.result.ok && reported === null,
    report: setReported,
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
