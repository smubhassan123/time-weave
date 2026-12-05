import type { ReactNode } from 'react';

import { arabicRuns } from '@/shared/editor';

import { ArabicText } from './arabic-text';

/**
 * Text of any author or source, with each Arabic phrase in it isolated and set in Arabic type
 * (plan 10.9), as every Arabic string on the page is. Text with no Arabic comes out unchanged.
 */
export function IsolatedText({ children }: { children: string }) {
  const runs = arabicRuns(children);
  if (runs.length === 0) {
    return children;
  }
  const parts: ReactNode[] = [];
  let at = 0;
  for (const run of runs) {
    parts.push(children.slice(at, run.start));
    parts.push(<ArabicText key={run.start}>{children.slice(run.start, run.end)}</ArabicText>);
    at = run.end;
  }
  parts.push(children.slice(at));
  return <>{parts}</>;
}
