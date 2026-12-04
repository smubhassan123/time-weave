import { notFound } from 'next/navigation';

import { FeaturedEditor } from '@/client/author/featured-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorComparisonEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved featured comparison. */
export default async function EditFeaturedPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const page = await loadAuthorComparisonEditor(db, id.data);
  if (page === null) {
    notFound();
  }
  return <FeaturedEditor key={id.data} data={page.data} entities={page.entities} />;
}
