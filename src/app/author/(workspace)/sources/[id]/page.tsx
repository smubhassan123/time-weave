import { notFound } from 'next/navigation';

import { SourceEditor } from '@/client/author/source-editor';
import { requireAuthorPage } from '@/server/auth';
import { loadAuthorSourceEditor } from '@/server/author';
import { idSchema } from '@/shared/model';

/** The editor of one saved source. */
export default async function EditSourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { db } = await requireAuthorPage();
  const id = idSchema.safeParse((await params).id);
  if (!id.success) {
    notFound();
  }
  const page = await loadAuthorSourceEditor(db, id.data);
  if (page === null) {
    notFound();
  }
  return <SourceEditor key={id.data} data={page.data} files={page.files} />;
}
