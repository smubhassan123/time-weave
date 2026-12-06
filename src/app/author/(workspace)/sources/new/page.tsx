import { notFound } from 'next/navigation';

import { SourceEditor } from '@/client/author/source-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorSourceEditor } from '@/server/author';

/** A new source. */
export default async function NewSourcePage() {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorSourceEditor(db, null);
  if (page === null) {
    notFound();
  }
  return <SourceEditor data={page.data} files={page.files} />;
}
