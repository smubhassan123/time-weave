'use client';

import { strings } from '@/shared/strings';

import { StatusPage } from './status-page';

/** The page for a page that broke (M61), in the public shell: "Try again" and the ways on. */
export function ErrorPage({ reset }: { reset: () => void }) {
  const text = strings.statusPages.error;
  return (
    <StatusPage title={text.title} text={text.text}>
      <button type="button" onClick={reset}>
        {text.retry}
      </button>
    </StatusPage>
  );
}
