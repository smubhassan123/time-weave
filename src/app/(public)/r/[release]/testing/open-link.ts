import { notFound } from 'next/navigation';

import type { LinkRef } from '@/server/public/links';
import { idSchema, releaseParamSchema } from '@/shared/model';

/**
 * Stands in for `openLink` in the tests of the pages: the address is right as it is, so the page
 * reads the release and the ids it was given, and a name that is not an id is a slug nothing
 * has (a 404). `open-link.test.ts` checks the real one.
 */
export function openAsWritten(input: { release: string; refs: readonly LinkRef[] }) {
  const release = releaseParamSchema.safeParse(input.release);
  if (!release.success || input.refs.some(({ ref }) => !idSchema.safeParse(ref).success)) {
    notFound();
  }
  return Promise.resolve({
    kind: 'open' as const,
    release: release.data,
    ids: input.refs.map(({ ref }) => ref),
    notice: null,
  });
}
