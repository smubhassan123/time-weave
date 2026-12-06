import { notFound } from 'next/navigation';

import { PassageEditor } from '@/client/author/passage-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorPassageEditor } from '@/server/author';

/** A new passage. */
export default async function NewPassagePage() {
  const { db } = await requireAuthorPage();
  const page = await loadAuthorPassageEditor(db, null);
  if (page === null) {
    notFound();
  }
  return <PassageEditor data={page.data} options={page.options} />;
}
