import { notFound } from 'next/navigation';

import { ArchivedLink } from '@/client/components/archived-link';
import { LinkNotices } from '@/client/components/link-notices';
import { titled } from '@/client/components/page-title';
import { SearchResults } from '@/client/components/search-results';
import { pinnedRelease } from '@/server/public/deps';
import { getSearch } from '@/server/public/search';
import { hrefs, searchQuerySchema } from '@/shared/model';
import { strings } from '@/shared/strings';

import type { Query } from '../link-address';
import { openLink } from '../open-link';

// A release is read from the database at request time, and a search is never the same twice.
export const dynamic = 'force-dynamic';

export const metadata = titled(strings.search.title);

/**
 * Search (W11 on the web, M13 on a phone): lives, events, places, reading paths, and passages in the
 * release named by the path that answer `?q=`, whatever the spelling, accents, or script. The
 * page is the whole answer: the field is a plain form that opens the page again with the new
 * text.
 */
export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ release: string }>;
  searchParams: Promise<Query>;
}) {
  const query = await searchParams;
  // A repeated or over-long `q` is not a search.
  const request = searchQuerySchema.safeParse(query);
  if (!request.success) {
    notFound();
  }
  const link = await openLink({
    release: (await params).release,
    query,
    refs: [],
    address: (release) => ({ pathname: hrefs.search(release), query }),
  });
  if (link.kind === 'archived') {
    return <ArchivedLink title={link.title} />;
  }
  const { deps, release } = await pinnedRelease(link.release);
  return (
    <>
      <LinkNotices notice={link.notice} />
      <SearchResults results={await getSearch(deps, release, request.data.q)} />
    </>
  );
}
