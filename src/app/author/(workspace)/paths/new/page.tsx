import { notFound } from 'next/navigation';

import { PathEditor } from '@/client/author/path-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorPathEditor } from '@/server/author';

/** A new reading path. */
export default async function NewPathPage() {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorPathEditor(db, null);
  if (page === null) {
    notFound();
  }
  return <PathEditor data={page.data} options={page.options} />;
}
