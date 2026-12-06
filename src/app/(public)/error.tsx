'use client';

import { ErrorPage } from '@/client/components/error-page';

/** A public page that broke: the message and "Try again", inside the public shell. */
export default function PublicError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorPage reset={reset} />;
}
