import { notFound } from 'next/navigation';

import { PathEditor } from '@/client/author/path-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorPathEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved reading path. */
export default async function EditPathPage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const page = await loadAuthorPathEditor(db, id.data);
  if (page === null) {
    notFound();
  }
  return <PathEditor key={id.data} data={page.data} options={page.options} />;
}
