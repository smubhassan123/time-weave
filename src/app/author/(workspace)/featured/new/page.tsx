import { notFound } from 'next/navigation';

import { FeaturedEditor } from '@/client/author/featured-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorComparisonEditor } from '@/server/author';

/** A new featured comparison. */
export default async function NewFeaturedPage() {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorComparisonEditor(db, null);
  if (page === null) {
    notFound();
  }
  return <FeaturedEditor data={page.data} entities={page.entities} />;
}
