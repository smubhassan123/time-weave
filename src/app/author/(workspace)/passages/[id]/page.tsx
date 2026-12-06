import { notFound } from 'next/navigation';

import { PassageEditor } from '@/client/author/passage-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorPassageEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved passage. */
export default async function EditPassagePage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const page = await loadAuthorPassageEditor(db, id.data);
  if (page === null) {
    notFound();
  }
  return <PassageEditor key={id.data} data={page.data} options={page.options} />;
}
